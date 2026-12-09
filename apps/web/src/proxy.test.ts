import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/env.server", () => ({
  serverEnv: { API_INTERNAL_BASE_URL: "http://api.test/api/v1", SESSION_COOKIE_NAME: "jasana_rt", SESSION_COOKIE_SECURE: false },
}))

import { config, isDocumentRequest, proxy, publicDetailOf } from "./proxy"

const LISTING = "3f1c9a52-8b7d-4e2a-9c1f-0a1b2c3d4e5f"
const fetchMock = vi.fn<typeof fetch>()

const req = (path: string, headers: Record<string, string> = {}) => new NextRequest(new URL(path, "http://web.test"), { headers })
const rewriteOf = (res: Response) => res.headers.get("x-middleware-rewrite")

describe("proxy halaman publik (usulan D388, H126)", () => {
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal("fetch", fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it("id bukan UUID langsung 404 tanpa bertanya ke API", async () => {
    const res = await proxy(req("/listing/abc"))
    expect(res.status).toBe(404)
    expect(rewriteOf(res)).toBe("http://web.test/listing/tidak-ditemukan")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("API 404 → rewrite 404; HEAD membawa IP pengunjung paling kanan", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }))
    const res = await proxy(req(`/penyedia/${LISTING}`, { "x-forwarded-for": "10.0.0.1, 203.0.113.7" }))
    expect(res.status).toBe(404)
    expect(rewriteOf(res)).toBe("http://web.test/penyedia/tidak-ditemukan")
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe(`http://api.test/api/v1/providers/${LISTING}`)
    expect(init?.method).toBe("HEAD")
    expect(init?.headers).toEqual({ "X-Forwarded-For": "203.0.113.7" })
  })

  it.each([200, 500, 503])("API %i → halaman dirender seperti biasa", async (status) => {
    fetchMock.mockResolvedValue(new Response(null, { status }))
    const res = await proxy(req(`/listing/${LISTING}`))
    expect(res.status).toBe(200)
    expect(rewriteOf(res)).toBeNull()
  })

  it("timeout atau galat jaringan → halaman dirender, soft-404 jadi cadangan", async () => {
    fetchMock.mockRejectedValue(new DOMException("timeout", "TimeoutError"))
    const res = await proxy(req(`/listing/${LISTING}`))
    expect(res.status).toBe(200)
    expect(rewriteOf(res)).toBeNull()
  })

  it.each([
    ["RSC", { rsc: "1" }],
    ["Next-Router-Prefetch", { "next-router-prefetch": "1" }],
    ["Purpose: prefetch", { purpose: "prefetch" }],
    ["Sec-Purpose: prefetch;prerender", { "sec-purpose": "prefetch;prerender" }],
  ])("permintaan %s tidak memicu HEAD", async (_, headers) => {
    const res = await proxy(req(`/listing/${LISTING}`, headers))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(rewriteOf(res)).toBeNull()
    // Bukan UUID pun dilewati: navigasi klien tetap soft-404.
    await proxy(req("/listing/abc", headers))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("isDocumentRequest hanya untuk dokumen penuh", () => {
    expect(isDocumentRequest(new Headers({ accept: "text/html" }))).toBe(true)
    expect(isDocumentRequest(new Headers({ rsc: "1" }))).toBe(false)
  })

  it("rute 404 statis dan path lebih dalam tidak diperiksa", () => {
    expect(publicDetailOf("/listing/tidak-ditemukan")).toBeNull()
    expect(publicDetailOf("/penyedia/tidak-ditemukan")).toBeNull()
    expect(publicDetailOf(`/listing/${LISTING}/ulasan`)).toBeNull()
    expect(publicDetailOf("/listing/%E0%A4%A")).toEqual({ kind: "listing", id: "%E0%A4%A" })
  })

  it("area login tetap: tanpa penanda dialihkan ke /masuk, dengan penanda lolos", async () => {
    const guest = await proxy(req("/usaha/jasa?tab=draf"))
    expect(guest.status).toBe(307)
    expect(guest.headers.get("location")).toContain("/masuk")
    const member = new NextRequest(new URL("/usaha/jasa", "http://web.test"), { headers: { cookie: "jasana_sesi=1" } })
    expect((await proxy(member)).status).toBe(200)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("matcher mencakup dua halaman publik", () => {
    expect(config.matcher).toEqual(expect.arrayContaining(["/listing/:id", "/penyedia/:id"]))
  })
})
