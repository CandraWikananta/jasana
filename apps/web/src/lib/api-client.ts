import type { ErrorEnvelope, PaginationMeta, SuccessEnvelope } from "@jasana/shared"
import { ApiError, parseRetryAfter } from "./api-error"
import { publicEnv } from "./env"
import { clearSession, ensureAccessToken, hasSessionFlag, redirectToLogin, refreshSession } from "./session"

// PRD Frontend 7.1. Body dan respons snake_case apa adanya.
export { ApiError } from "./api-error"

export type QueryParams = Record<string, string | number | boolean | null | undefined>

type ApiInit = RequestInit & {
  query?: QueryParams
  /**
   * Usulan D413: fetch untuk cache bersama ("use cache", data yang sama untuk semua pengunjung, mis. beranda).
   * Sengaja tanpa X-Forwarded-For: header pengunjung pertama tidak boleh ikut tersimpan dan dipakai semua orang
   * (pengecualian sadar D386). Hanya mematikan peringatan dev; tidak dikirim ke fetch.
   */
  shared?: boolean
}

/**
 * Asal fetch dari Server Component: visitorHeaders() (D386) untuk data per pengunjung, atau "shared" untuk
 * cache bersama (usulan D413). Client tidak mengisinya.
 */
export type ServerOrigin = HeadersInit | "shared"

export function serverInit(origin: ServerOrigin | undefined): Pick<ApiInit, "headers" | "shared"> {
  return origin === "shared" ? { shared: true } : { headers: origin }
}

const isBrowser = () => typeof window !== "undefined"

/**
 * Usulan D330: base relatif (uji HP lewat tunnel) dijadikan absolut. Browser memakai origin halaman, lalu
 * rewrites Next meneruskan ke API; SSR halaman publik langsung ke API_INTERNAL_BASE_URL (server ke server).
 */
export function resolveApiBase(base: string, browserOrigin: string | null, internalBase: string | undefined): string {
  if (!base.startsWith("/")) return base
  if (browserOrigin) return browserOrigin + base
  if (!internalBase) throw new Error("API_INTERNAL_BASE_URL wajib diisi untuk NEXT_PUBLIC_API_BASE_URL relatif")
  return internalBase.replace(/\/$/, "")
}

function buildUrl(path: string, query: QueryParams | undefined): URL {
  const base = resolveApiBase(publicEnv.NEXT_PUBLIC_API_BASE_URL, isBrowser() ? window.location.origin : null, process.env.API_INTERNAL_BASE_URL)
  const url = new URL(base + path)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value))
  }
  return url
}

async function send(url: URL, init: RequestInit, bearer: string | null): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set("Accept", "application/json")
  // FormData (bukti komplain, D80): browser yang memasang multipart beserta boundary-nya.
  const multipart = typeof FormData !== "undefined" && init.body instanceof FormData
  if (init.body !== undefined && !multipart && !headers.has("Content-Type")) headers.set("Content-Type", "application/json")
  if (bearer) headers.set("Authorization", `Bearer ${bearer}`)
  try {
    return await fetch(url, { ...init, headers })
  } catch {
    throw new ApiError(0, null)
  }
}

/**
 * W9b Bagian 2 butir 0: fetch dari server tanpa X-Forwarded-For membuat seluruh pengunjung berbagi satu
 * batas IP di Express. Peringatan dev saja, supaya Server Component baru tidak lupa memakai visitorHeaders().
 */
function warnMissingVisitorHeaders(path: string, init: RequestInit, shared: boolean): void {
  if (shared || isBrowser() || process.env.NODE_ENV !== "development") return
  if (new Headers(init.headers).has("X-Forwarded-For")) return
  console.warn(`[api-client] ${path} dipanggil dari server tanpa X-Forwarded-For. Teruskan visitorHeaders() (W9b butir 0, H128).`)
}

/** Token sebelum request. Kegagalan refresh karena jaringan tidak menggagalkan request publik. */
async function currentBearer(): Promise<string | null> {
  if (!isBrowser()) return null
  try {
    return await ensureAccessToken()
  } catch {
    return null
  }
}

export async function apiFetch<T>(
  path: string,
  { query, shared = false, ...init }: ApiInit = {},
): Promise<{ data: T; meta?: PaginationMeta }> {
  const url = buildUrl(path, query)
  warnMissingVisitorHeaders(path, init, shared)

  const bearer = await currentBearer()
  let res = await send(url, init, bearer)

  // 401: refresh sekali (single-flight, D212), lalu ulangi. Hanya kalau memang ada sesi, supaya
  // tamu di halaman publik tidak pernah dialihkan ke /masuk.
  if (res.status === 401 && isBrowser() && (bearer !== null || hasSessionFlag())) {
    // Refresh yang melempar (API mati atau 5xx) bukan bukti sesi berakhir (D231): errornya
    // diteruskan ke pemanggil, sesi dan cookie dibiarkan, tidak dialihkan ke /masuk (H137).
    const refreshed = await refreshSession()
    if (refreshed) res = await send(url, init, await currentBearer())
    if (!refreshed || res.status === 401) {
      clearSession()
      redirectToLogin()
    }
  }

  const body = (await res.json().catch(() => null)) as SuccessEnvelope<T> | ErrorEnvelope | null
  if (res.ok && body?.success === true) return { data: body.data, meta: body.meta }
  const retryAfter = parseRetryAfter(res.headers.get("retry-after"))
  if (body?.success === false) throw new ApiError(res.status, body.error.code, body.error.details ?? [], retryAfter, body.error.message ?? null)
  throw new ApiError(res.status, null, [], retryAfter)
}

/**
 * 404, atau 422 VALIDATION_ERROR karena id di URL bukan UUID: keduanya "tidak ditemukan".
 * Hanya untuk GET berdasarkan id, yang satu-satunya inputnya adalah id itu.
 */
export function isNotFound(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 404 || err.code === "VALIDATION_ERROR")
}

/** Kebijakan retry TanStack Query: sekali untuk jaringan putus atau 5xx. 4xx tidak berubah kalau diulang, jadi langsung error state. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false
  return failureCount < 1
}
