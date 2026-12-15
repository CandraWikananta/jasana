import type { Page, Request, Route } from "@playwright/test"

// Sesi dan API TIRUAN bersama untuk spec W9c1 (page.route): tanpa login, tanpa menulis data. Halaman publik yang
// dirender server tetap membaca API sungguhan di port 3000, jadi API harus berjalan.

export const CORS = {
  "access-control-allow-origin": "http://localhost:3100",
  "access-control-allow-credentials": "true",
  "access-control-allow-headers": "content-type,authorization",
  "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
}

export const ok = (route: Route, data: unknown, meta?: unknown) =>
  route.fulfill({ headers: CORS, json: { success: true, data, ...(meta ? { meta } : {}) } })
export const fail = (route: Route, status: number, code: string, details: unknown[] = []) =>
  route.fulfill({ status, headers: CORS, json: { success: false, error: { code, message: code, details } } })

export const PROV = "60000000-0000-4000-8000-000000000001"

const ME_BASE = {
  id: "u1",
  full_name: "Uji Perapian",
  email: "uji@contoh.id",
  pending_email: null,
  phone: "+6281234567890",
  role: "CLIENT",
  avatar_url: null,
  email_verified: true,
  email_verified_at: "2026-11-01T00:00:00.000Z",
  created_at: "2026-11-01T00:00:00.000Z",
  provider: null,
  worker: null,
}
export const ME_CLIENT = ME_BASE
export const ME_OWNER = {
  ...ME_BASE,
  provider: { id: PROV, provider_type: "BUSINESS", verification_status: "VERIFIED" },
  worker: { id: "w-own", provider_profile_id: PROV, is_owner: true },
}
export const ME_ADMIN = { ...ME_BASE, role: "ADMIN" }

export const PROVIDER_DETAIL = {
  id: PROV,
  user_id: "u1",
  provider_type: "BUSINESS",
  requested_provider_type: null,
  business_name: "Usaha Uji Perapian",
  bio: "Usaha uji untuk e2e.",
  verification_status: "VERIFIED",
  verified_at: "2026-11-02T00:00:00.000Z",
  rejection_reason: null,
  base_address: "Jl. Uji No. 1, Denpasar",
  base_latitude: -8.65,
  base_longitude: 115.21,
  service_radius_km: 10,
  rating_average: 4.5,
  rating_count: 2,
  completed_orders_count: 3,
  created_at: "2026-11-01T00:00:00.000Z",
  updated_at: "2026-11-02T00:00:00.000Z",
  documents: [],
  missing_documents: [],
}

/** Penangan per `METHOD /path` (tanpa /api/v1 dan tanpa query). Mengembalikan undefined = lanjut ke bawaan. */
export type Handler = (route: Route, url: URL, request: Request) => Promise<void> | void | undefined

export interface ApiCalls {
  /** Seluruh permintaan non-OPTIONS, `METHOD /path?query`. */
  all: URL[]
  bodies: Record<string, unknown[]>
}

export async function mockApi(page: Page, opts: { me?: unknown; handlers?: Record<string, Handler> } = {}): Promise<ApiCalls> {
  const calls: ApiCalls = { all: [], bodies: {} }
  await page.context().addCookies([{ name: "jasana_sesi", value: "1", url: "http://localhost:3100" }])
  await page.route("**/api/session/refresh", (route) => route.fulfill({ json: { success: true, data: { access_token: "uji", expires_in: 900 } } }))
  await page.route("**/socket.io/**", () => undefined)
  // Ubin peta tidak dibutuhkan, dan jangan ke jaringan luar.
  await page.route(/tile\.openstreetmap\.org|basemaps\.cartocdn\.com/, (route) => route.abort())
  await page.route("**/api/v1/**", (route: Route) => {
    const request = route.request()
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS })
    const url = new URL(request.url())
    const path = url.pathname.replace(/^\/api\/v1/, "")
    const key = `${request.method()} ${path}`
    calls.all.push(url)
    if (request.method() !== "GET") (calls.bodies[key] ??= []).push(request.postDataJSON())
    const handled = opts.handlers?.[key]?.(route, url, request)
    if (handled) return handled
    if (path === "/auth/me") return ok(route, opts.me ?? ME_CLIENT)
    if (path === "/providers/me") return ok(route, PROVIDER_DETAIL)
    if (path === "/notifications/unread-count") return ok(route, { count: 0 })
    return ok(route, [], { page: 1, limit: 20, total: 0 })
  })
  return calls
}

/** Klik sebelum hidrasi tidak mengirim apa-apa (pelajaran W4a). */
export async function open(page: Page, url: string) {
  await page.goto(url, { waitUntil: "load" })
  await page.waitForTimeout(1500)
}
