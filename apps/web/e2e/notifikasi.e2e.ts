import { expect, test, type Page, type Route } from "@playwright/test"

// Pusat notifikasi (W9a, usulan D371 sampai D373) dengan sesi dan API TIRUAN (page.route): tanpa login,
// tanpa menulis data. Empat state, filter dan halaman di URL, tanda dibaca, lencana lonceng, dan rute area.

const CORS = {
  "access-control-allow-origin": "http://localhost:3100",
  "access-control-allow-credentials": "true",
  "access-control-allow-headers": "content-type,authorization",
  "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
}
const ORDER = "40000000-0000-4000-8000-000000000001"

type Note = {
  id: string
  type: string
  title: string
  body: string | null
  reference_type: string | null
  reference_id: string | null
  recipient_role: string | null
  is_read: boolean
  read_at: string | null
  created_at: string
}

const note = (i: number, extra: Partial<Note> = {}): Note => ({
  id: String(i),
  type: "ORDER_STATUS",
  title: `Pesanan diterima ${i}`,
  body: "Penyedia menerima pesananmu. Selesaikan pembayaran sebelum batas waktunya.",
  reference_type: "order",
  reference_id: ORDER,
  recipient_role: "CLIENT",
  is_read: i > 12,
  read_at: null,
  created_at: new Date(Date.now() - i * 15 * 60_000).toISOString(),
  ...extra,
})

const ME_CLIENT = {
  id: "u1", full_name: "Uji", email: "uji@contoh.id", pending_email: null, phone: "+6281234567890", role: "CLIENT", avatar_url: null,
  email_verified: true, email_verified_at: "2026-11-01T00:00:00.000Z", created_at: "2026-11-01T00:00:00.000Z", provider: null, worker: null,
}
const ME_OWNER = {
  ...ME_CLIENT,
  provider: { id: "prov", provider_type: "BUSINESS", verification_status: "VERIFIED" },
  worker: { id: "w1", provider_profile_id: "prov", is_owner: true },
}

const ok = (route: Route, data: unknown, meta?: unknown) => route.fulfill({ headers: CORS, json: { success: true, data, ...(meta ? { meta } : {}) } })
const fail = (route: Route, status: number, code: string) =>
  route.fulfill({ status, headers: CORS, json: { success: false, error: { code, message: code, details: [] } } })

type Opts = { me?: unknown; notes?: Note[]; failList?: boolean }

/** State tiruan: PATCH mengubah barisnya, jadi refetch setelah mutasi melihat hasilnya. */
async function mock(page: Page, opts: Opts = {}) {
  const notes = opts.notes ?? Array.from({ length: 25 }, (_, i) => note(i + 1))
  const calls = { lists: [] as URLSearchParams[], read: [] as string[], readAll: 0 }
  await page.context().addCookies([{ name: "jasana_sesi", value: "1", url: "http://localhost:3100" }])
  await page.route("**/api/session/refresh", (route) => route.fulfill({ json: { success: true, data: { access_token: "uji", expires_in: 900 } } }))
  await page.route("**/socket.io/**", () => undefined)
  await page.route("**/api/v1/**", (route: Route) => {
    const req = route.request()
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS })
    const url = new URL(req.url())
    const path = url.pathname.replace(/^\/api\/v1/, "")
    if (path === "/auth/me") return ok(route, opts.me ?? ME_CLIENT)
    if (path === "/providers/me") return ok(route, { id: "prov", provider_type: "BUSINESS", verification_status: "VERIFIED", documents: [], missing_documents: [] })
    if (req.method() === "PATCH" && path === "/notifications/read-all") {
      calls.readAll++
      const unread = notes.filter((n) => !n.is_read)
      unread.forEach((n) => Object.assign(n, { is_read: true, read_at: new Date().toISOString() }))
      return ok(route, { updated: unread.length })
    }
    const read = path.match(/^\/notifications\/(\d+)\/read$/)
    if (req.method() === "PATCH" && read) {
      calls.read.push(read[1])
      const n = notes.find((x) => x.id === read[1])!
      Object.assign(n, { is_read: true, read_at: new Date().toISOString() })
      return ok(route, n)
    }
    if (path === "/notifications") {
      const q = url.searchParams
      if (q.get("limit") !== "1") calls.lists.push(q)
      if (opts.failList && q.get("limit") !== "1") return fail(route, 500, "INTERNAL_ERROR")
      const page = Number(q.get("page") ?? 1)
      const limit = Number(q.get("limit") ?? 20)
      const rows = q.get("is_read") === "false" ? notes.filter((n) => !n.is_read) : notes
      const unread = notes.filter((n) => !n.is_read).length
      return ok(route, rows.slice((page - 1) * limit, page * limit), { page, limit, total: rows.length, unread_count: unread })
    }
    if (path.startsWith("/orders/")) return fail(route, 404, "NOT_FOUND")
    return ok(route, [], { page: 1, limit: 20, total: 0 })
  })
  return calls
}

async function open(page: Page, url: string) {
  await page.goto(url, { waitUntil: "load" })
  await page.waitForTimeout(1500)
}

test("pelanggan di HP: lencana navigasi bawah, butir belum dibaca, dan klik menandai lalu membuka pesanan", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const calls = await mock(page)
  await open(page, "/notifikasi")
  await expect(page.getByRole("heading", { level: 1, name: "Notifikasi" })).toBeVisible()
  const navItem = page.getByRole("link", { name: "Notifikasi, 12 belum dibaca" })
  await expect(navItem).toBeVisible()
  await expect(navItem).toContainText("9+")
  await expect(page.getByRole("link", { name: /Belum dibaca: Pesanan diterima 1\b/ })).toBeVisible()
  // Akun yang hanya pelanggan tidak diberi label area.
  await expect(page.getByText("Pelanggan", { exact: true })).toHaveCount(0)

  // Yang sudah dibaca tidak mengirim PATCH.
  await page.getByRole("link", { name: /^Pesanan diterima 13\b/ }).click()
  await expect(page).toHaveURL(new RegExp(`/pesanan/${ORDER}$`))
  expect(calls.read).toEqual([])

  await page.goBack()
  await page.getByRole("link", { name: /Belum dibaca: Pesanan diterima 2\b/ }).click()
  await expect(page).toHaveURL(new RegExp(`/pesanan/${ORDER}$`))
  await expect.poll(() => calls.read).toEqual(["2"])
})

test("filter dan halaman dibaca dari URL; ganti filter kembali ke halaman 1", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const calls = await mock(page)
  await open(page, "/notifikasi?halaman=2")
  await expect(page.getByText("Halaman 2 dari 2")).toBeVisible()
  expect(calls.lists.at(-1)?.get("page")).toBe("2")
  expect(calls.lists.at(-1)?.has("is_read")).toBe(false)

  await page.getByRole("tab", { name: /Belum dibaca/ }).click()
  await expect(page).toHaveURL(/\/notifikasi\?filter=belum$/)
  await expect.poll(() => calls.lists.at(-1)?.get("is_read")).toBe("false")
  expect(calls.lists.at(-1)?.get("page")).toBe("1")
  await expect(page.getByRole("listitem")).toHaveCount(12)

  await page.getByRole("tab", { name: "Semua" }).click()
  await expect(page).toHaveURL(/\/notifikasi$/)
})

test("Tandai semua dibaca: satu PATCH, toast, lencana hilang, tab Belum dibaca kosong", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const calls = await mock(page)
  await open(page, "/notifikasi?filter=belum")
  const bell = page.getByRole("banner").getByRole("link", { name: "Notifikasi, 12 belum dibaca" })
  await expect(bell).toHaveAttribute("aria-current", "page")
  await page.getByRole("button", { name: "Tandai semua dibaca" }).click()
  await expect(page.getByText("Semua notifikasi sudah dibaca").first()).toBeVisible()
  expect(calls.readAll).toBe(1)
  await expect(page.getByRole("banner").getByRole("link", { name: "Notifikasi", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Tandai semua dibaca" })).toBeDisabled()
  await page.getByRole("link", { name: "Lihat semua notifikasi" }).click()
  await expect(page).toHaveURL(/\/notifikasi$/)
})

test("kosong dan galat", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await mock(page, { notes: [] })
  await open(page, "/notifikasi")
  await expect(page.getByText("Belum ada notifikasi")).toBeVisible()
  await expect(page.getByRole("button", { name: "Tandai semua dibaca" })).toBeDisabled()

  await page.unrouteAll({ behavior: "ignoreErrors" })
  await mock(page, { failList: true })
  await open(page, "/notifikasi")
  await expect(page.getByRole("button", { name: "Coba lagi" })).toBeVisible()
})

test("akun banyak area: /usaha/notifikasi di layout sidebar, tautan per peran, dan label area", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const notes = [
    note(1, { title: "Pesanan baru masuk", recipient_role: "PROVIDER" }),
    note(2, { title: "Tawaran baru", recipient_role: "OFFERED_WORKER" }),
    note(3, { title: "Pesan baru", type: "ORDER_MESSAGE", recipient_role: "WORKER" }),
    note(4, { title: "Catatan lama", recipient_role: null }),
    note(5, { title: "Lamaran baru", type: "WORKER_APPLICATION", reference_type: "provider_worker", recipient_role: "PROVIDER" }),
  ]
  const calls = await mock(page, { me: ME_OWNER, notes })
  await open(page, "/usaha/notifikasi")
  await expect(page.getByRole("navigation", { name: /Menu/ }).first()).toBeVisible()
  await expect(page.getByRole("banner").getByRole("link", { name: /^Notifikasi/ })).toHaveAttribute("href", "/usaha/notifikasi")
  await expect(page.getByRole("link", { name: /Pesanan baru masuk/ })).toHaveAttribute("href", `/usaha/pesanan/${ORDER}`)
  await expect(page.getByRole("link", { name: /Tawaran baru/ })).toHaveAttribute("href", "/pekerja")
  await expect(page.getByRole("link", { name: /Pesan baru/ })).toHaveAttribute("href", `/pekerja/tugas/${ORDER}?tab=pesan`)
  await expect(page.getByRole("link", { name: /Lamaran baru/ })).toHaveAttribute("href", "/usaha/pekerja")
  await expect(page.getByText("Usaha", { exact: true }).first()).toBeVisible()
  await expect(page.getByText("Pekerja", { exact: true }).first()).toBeVisible()

  // Baris lama tanpa peran di akun banyak area: tanpa tautan, klik hanya menandai dibaca (H237).
  await page.getByRole("button", { name: /Catatan lama/ }).click()
  await expect.poll(() => calls.read).toEqual(["4"])
  await expect(page).toHaveURL(/\/usaha\/notifikasi$/)
})

test("pekerja: lonceng di header area pekerja", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mock(page, { me: ME_OWNER, notes: [note(1, { recipient_role: "WORKER" })] })
  await open(page, "/pekerja/notifikasi")
  await expect(page.getByRole("heading", { level: 1, name: "Notifikasi" })).toBeVisible()
  const bell = page.getByRole("banner").getByRole("link", { name: "Notifikasi, 1 belum dibaca" })
  await expect(bell).toHaveAttribute("aria-current", "page")
  await expect(bell).toContainText("1")
})

test("?halaman= di atas jumlah halaman dialihkan ke halaman terakhir (usulan D391, H199)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const calls = await mock(page)
  await open(page, "/notifikasi?halaman=9")
  await expect(page).toHaveURL(/\/notifikasi\?halaman=2$/)
  await expect(page.getByText("Halaman 2 dari 2")).toBeVisible()
  await expect(page.getByText("Belum ada notifikasi")).toHaveCount(0)
  expect(calls.lists.at(-1)?.get("page")).toBe("2")
})
