import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError, apiFetch, resolveApiBase, shouldRetry } from "./api-client"
import { getAccessToken, getSessionStatus, resetSessionForTests } from "./session"

describe("shouldRetry", () => {
  it("jaringan putus dan 5xx diulang sekali saja", () => {
    expect(shouldRetry(0, new ApiError(0, null))).toBe(true)
    expect(shouldRetry(1, new ApiError(0, null))).toBe(false)
    expect(shouldRetry(0, new ApiError(503, "SERVICE_UNAVAILABLE"))).toBe(true)
    expect(shouldRetry(0, new Error("lain"))).toBe(true)
  })

  it("4xx tidak diulang", () => {
    expect(shouldRetry(0, new ApiError(404, "NOT_FOUND"))).toBe(false)
    expect(shouldRetry(0, new ApiError(422, "VALIDATION_ERROR"))).toBe(false)
    expect(shouldRetry(0, new ApiError(429, "RATE_LIMIT_EXCEEDED"))).toBe(false)
  })
})

// --- Retry 401 (PRD Frontend 7.1) -------------------------------------------------------------

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
}
const ok = (data: unknown) => json(200, { success: true, data })
const unauthorized = () => json(401, { success: false, error: { code: "UNAUTHORIZED", message: "x", details: [] } })

let assign: ReturnType<typeof vi.fn>
let fetchMock: ReturnType<typeof vi.fn>

function installBrowser(cookie: string) {
  assign = vi.fn()
  vi.stubGlobal("window", { location: { pathname: "/pesanan", search: "?tab=aktif", assign } })
  vi.stubGlobal("document", { cookie })
  vi.stubGlobal("navigator", {})
}

/** apiResponses dipakai berurutan untuk request ke API; refresh selalu menerbitkan token baru. */
function route(apiResponses: Array<() => Response>, refreshResponse?: () => Response) {
  let issued = 0
  fetchMock = vi.fn((input: string | URL) => {
    if (String(input).endsWith("/api/session/refresh")) {
      return Promise.resolve(refreshResponse ? refreshResponse() : ok({ access_token: `akses-${++issued}`, expires_in: 900 }))
    }
    const next = apiResponses.shift()
    if (!next) throw new Error(`request tak terduga ke ${String(input)}`)
    return Promise.resolve(next())
  })
  vi.stubGlobal("fetch", fetchMock)
}

const apiCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).startsWith("http://api.test"))
const bearerOf = (call: unknown[]) => new Headers((call[1] as RequestInit).headers).get("authorization")

describe("apiFetch dengan sesi", () => {
  beforeEach(() => resetSessionForTests())
  afterEach(() => vi.unstubAllGlobals())

  it("memasang Authorization dari memori pada request pertama", async () => {
    installBrowser("jasana_sesi=1")
    route([() => ok({ id: "u1" })])
    await apiFetch("/auth/me")
    expect(bearerOf(apiCalls()[0]!)).toBe("Bearer akses-1")
  })

  it("401: refresh sekali lalu ulangi dengan token baru", async () => {
    installBrowser("jasana_sesi=1")
    route([unauthorized, () => ok({ id: "u1" })])

    await expect(apiFetch("/auth/me")).resolves.toEqual({ data: { id: "u1" }, meta: undefined })

    const calls = apiCalls()
    expect(calls).toHaveLength(2)
    expect(bearerOf(calls[0]!)).toBe("Bearer akses-1")
    expect(bearerOf(calls[1]!)).toBe("Bearer akses-2")
    expect(assign).not.toHaveBeenCalled()
  })

  it("401 kedua: sesi dihapus dan diarahkan ke /masuk?next= halaman saat ini", async () => {
    installBrowser("jasana_sesi=1")
    route([unauthorized, unauthorized])

    await expect(apiFetch("/auth/me")).rejects.toMatchObject({ status: 401 })
    expect(apiCalls()).toHaveLength(2)
    expect(getAccessToken()).toBeNull()
    expect(getSessionStatus()).toBe("guest")
    expect(assign).toHaveBeenCalledWith("/masuk?next=%2Fpesanan%3Ftab%3Daktif")
  })

  it("refresh ditolak: tidak mengulang request, langsung ke /masuk", async () => {
    installBrowser("jasana_sesi=1")
    let first = true
    route([unauthorized], () => {
      if (first) {
        first = false
        return ok({ access_token: "akses-1", expires_in: 900 })
      }
      return unauthorized()
    })

    await expect(apiFetch("/auth/me")).rejects.toMatchObject({ status: 401 })
    expect(apiCalls()).toHaveLength(1)
    expect(assign).toHaveBeenCalledTimes(1)
  })

  // H137, D231: API mati atau 5xx saat refresh bukan bukti sesi berakhir.
  it("401 lalu refresh 5xx: error 503 diteruskan, sesi dan cookie dibiarkan, tidak ke /masuk", async () => {
    installBrowser("jasana_sesi=1")
    let first = true
    route([unauthorized], () => {
      if (first) {
        first = false
        return ok({ access_token: "akses-1", expires_in: 900 })
      }
      return json(503, { success: false, error: { code: "SERVICE_UNAVAILABLE", message: "x", details: [] } })
    })

    await expect(apiFetch("/auth/me")).rejects.toMatchObject({ status: 503, code: "SERVICE_UNAVAILABLE" })
    expect(apiCalls()).toHaveLength(1)
    expect(getAccessToken()).toBe("akses-1")
    expect(getSessionStatus()).toBe("authenticated")
    expect(assign).not.toHaveBeenCalled()
  })

  it("tamu tanpa sesi: 401 tidak memicu refresh maupun pengalihan", async () => {
    installBrowser("")
    route([unauthorized])
    await expect(apiFetch("/auth/me")).rejects.toMatchObject({ status: 401, code: "UNAUTHORIZED" })
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/api/session/"))).toBe(false)
    expect(assign).not.toHaveBeenCalled()
  })
})

describe("apiFetch Content-Type", () => {
  beforeEach(() => resetSessionForTests())
  afterEach(() => vi.unstubAllGlobals())
  const typeOf = (call: unknown[]) => new Headers((call[1] as RequestInit).headers).get("content-type")

  it("body JSON diberi application/json, FormData dibiarkan supaya browser memasang boundary multipart", async () => {
    installBrowser("")
    route([() => ok({}), () => ok({})])
    await apiFetch("/a", { method: "POST", body: JSON.stringify({ x: 1 }) })
    const form = new FormData()
    form.append("file", new Blob(["x"]), "bukti.jpg")
    await apiFetch("/b", { method: "POST", body: form })
    expect(typeOf(apiCalls()[0]!)).toBe("application/json")
    expect(typeOf(apiCalls()[1]!)).toBeNull()
  })
})

describe("resolveApiBase (usulan D330)", () => {
  it("URL lengkap apa adanya; path relatif ke origin halaman di browser, ke API internal di server", () => {
    expect(resolveApiBase("http://localhost:3000/api/v1", "https://x.ngrok-free.app", "http://i.test/api/v1")).toBe("http://localhost:3000/api/v1")
    expect(resolveApiBase("/api/v1", "https://x.ngrok-free.app", undefined)).toBe("https://x.ngrok-free.app/api/v1")
    expect(resolveApiBase("/api/v1", null, "http://localhost:3000/api/v1/")).toBe("http://localhost:3000/api/v1")
    expect(() => resolveApiBase("/api/v1", null, undefined)).toThrow(/API_INTERNAL_BASE_URL/)
  })
})

// --- Header pengunjung dari Server Component (W9b Bagian 2 butir 0) ------------------------------

describe("apiFetch dari server: X-Forwarded-For pengunjung", () => {
  let warn: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    route([() => ok([])])
    warn = vi.spyOn(console, "warn").mockImplementation(() => {})
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    warn.mockRestore()
  })

  it("header yang diteruskan sampai ke API internal apa adanya", async () => {
    await apiFetch("/categories", { headers: { "X-Forwarded-For": "203.0.113.7" } })
    const [url, init] = fetchMock.mock.calls[0]!
    expect(String(url)).toBe("http://api.test/api/v1/categories")
    expect(new Headers((init as RequestInit).headers).get("x-forwarded-for")).toBe("203.0.113.7")
  })

  it("mode dev: fetch server tanpa X-Forwarded-For diperingatkan, dengan header tidak", async () => {
    vi.stubEnv("NODE_ENV", "development")
    route([() => ok([]), () => ok([])])
    await apiFetch("/categories")
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0]![0])).toContain("visitorHeaders()")
    await apiFetch("/categories", { headers: { "X-Forwarded-For": "203.0.113.7" } })
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it("usulan D413: fetch cache bersama (shared) tidak diperingatkan dan opsinya tidak ikut ke fetch", async () => {
    vi.stubEnv("NODE_ENV", "development")
    await apiFetch("/categories", { shared: true })
    expect(warn).not.toHaveBeenCalled()
    const [, init] = fetchMock.mock.calls[0]!
    expect(init as RequestInit & { shared?: boolean }).not.toHaveProperty("shared")
    expect(new Headers((init as RequestInit).headers).has("x-forwarded-for")).toBe(false)
  })

  it("di browser tidak pernah diperingatkan: browser memanggil API langsung dengan IP-nya sendiri", async () => {
    vi.stubEnv("NODE_ENV", "development")
    installBrowser("")
    await apiFetch("/categories")
    expect(warn).not.toHaveBeenCalled()
  })
})
