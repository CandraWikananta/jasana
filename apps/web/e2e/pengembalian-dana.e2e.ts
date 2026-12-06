import { expect, test, type Page, type Route } from "@playwright/test"

// Antrean pengembalian dana admin (H202, usulan D375) dengan sesi dan API TIRUAN (page.route): tanpa login,
// tanpa menulis data. Tab status di URL, Sheet, catatan transfer, konfirmasi, periksa status, 409, kosong, galat.

const CORS = {
  "access-control-allow-origin": "http://localhost:3100",
  "access-control-allow-credentials": "true",
  "access-control-allow-headers": "content-type,authorization",
  "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
}
const ADMIN = {
  id: "a1", full_name: "Admin Uji", email: "admin@contoh.id", pending_email: null, phone: "+6281234567890", role: "ADMIN", avatar_url: null,
  email_verified: true, email_verified_at: "2026-11-01T00:00:00.000Z", created_at: "2026-11-01T00:00:00.000Z", provider: null, worker: null,
}

type Refund = Record<string, unknown> & { id: string; status: string }
const refund = (id: string, extra: Partial<Refund> = {}): Refund => ({
  id, order_id: `o-${id}`, order_number: `JSN-20261206-00${id.slice(-2)}`, payment_id: `p-${id}`, payment_method: "BANK_TRANSFER", type: "FULL",
  amount: 150_000, includes_platform_fee: true, reason: "Pesanan dibatalkan penyedia", status: "REQUESTED", xendit_refund_id: null,
  initiated_by: null, completed_by: null, completion_note: null, created_at: "2026-12-05T02:00:00.000Z", completed_at: null, ...extra,
})
const ID = (n: number) => `50000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`

const ok = (route: Route, data: unknown, meta?: unknown) => route.fulfill({ headers: CORS, json: { success: true, data, ...(meta ? { meta } : {}) } })
const fail = (route: Route, status: number, code: string) =>
  route.fulfill({ status, headers: CORS, json: { success: false, error: { code, message: code, details: [] } } })

type Opts = { rows?: Refund[]; failList?: boolean; complete?: (route: Route, id: string) => unknown; sync?: (route: Route, id: string) => unknown }

async function mock(page: Page, opts: Opts = {}) {
  const rows = opts.rows ?? [
    refund(ID(1)),
    refund(ID(2), { payment_method: "FAKE", status: "PROCESSING", xendit_refund_id: "rfd-uji-1" }),
    refund(ID(3), { payment_method: "EWALLET", status: "FAILED" }),
  ]
  const calls = { lists: [] as (string | null)[], completes: [] as unknown[], syncs: [] as string[] }
  await page.context().addCookies([{ name: "jasana_sesi", value: "1", url: "http://localhost:3100" }])
  await page.route("**/api/session/refresh", (route) => route.fulfill({ json: { success: true, data: { access_token: "uji", expires_in: 900 } } }))
  await page.route("**/socket.io/**", () => undefined)
  await page.route("**/api/v1/**", (route: Route) => {
    const req = route.request()
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS })
    const url = new URL(req.url())
    const path = url.pathname.replace(/^\/api\/v1/, "")
    if (path === "/auth/me") return ok(route, ADMIN)
    const action = path.match(/^\/admin\/refunds\/([^/]+)\/(complete|sync)$/)
    if (req.method() === "POST" && action) {
      const [, id, kind] = action
      if (kind === "complete") {
        calls.completes.push(req.postDataJSON())
        if (opts.complete) return opts.complete(route, id)
        const row = rows.find((r) => r.id === id)!
        Object.assign(row, { status: "COMPLETED", completed_by: "a1", completion_note: req.postDataJSON().completion_note, completed_at: "2026-12-06T03:00:00.000Z" })
        return ok(route, row)
      }
      calls.syncs.push(id)
      if (opts.sync) return opts.sync(route, id)
      const row = rows.find((r) => r.id === id)!
      Object.assign(row, { status: "COMPLETED", completed_at: "2026-12-06T03:00:00.000Z" })
      return ok(route, { refund: row, sync: { gateway_status: "SUCCEEDED", outcome: "PROCESSED", message: null } })
    }
    if (path === "/admin/refunds") {
      const status = url.searchParams.get("status")
      if (url.searchParams.get("limit") !== "1") calls.lists.push(status)
      if (opts.failList) return fail(route, 500, "INTERNAL_ERROR")
      const list = status ? rows.filter((r) => r.status === status) : rows
      return ok(route, list, { page: 1, limit: 20, total: list.length })
    }
    return ok(route, [], { page: 1, limit: 20, total: 0 })
  })
  return calls
}

async function open(page: Page, url: string) {
  await page.goto(url, { waitUntil: "load" })
  await page.waitForTimeout(1500)
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
})

test("bawaan Diajukan tanpa ?status, tab Gagal menulis ?status=FAILED, Semua menulis SEMUA", async ({ page }) => {
  const calls = await mock(page)
  await open(page, "/admin/pengembalian-dana")
  await expect(page.getByRole("heading", { level: 1, name: "Pengembalian dana" })).toBeVisible()
  await expect(page.getByRole("tab", { name: "Diajukan" })).toHaveAttribute("aria-selected", "true")
  expect(calls.lists.at(-1)).toBe("REQUESTED")
  const table = page.getByRole("region", { name: "Antrean pengembalian dana" })
  await expect(table.getByRole("row")).toHaveCount(2)
  await expect(table).toContainText("Transfer bank")
  await expect(table).toContainText("Perlu transfer manual")

  await page.getByRole("tab", { name: "Gagal" }).click()
  await expect(page).toHaveURL(/\/admin\/pengembalian-dana\?status=FAILED$/)
  await expect.poll(() => calls.lists.at(-1)).toBe("FAILED")
  await expect(table).toContainText("Uang elektronik")

  await page.getByRole("tab", { name: "Semua" }).click()
  await expect(page).toHaveURL(/status=SEMUA$/)
  await expect.poll(() => calls.lists.at(-1)).toBeNull()
  await expect(table.getByRole("row")).toHaveCount(4)
})

test("tandai selesai: catatan wajib di client, dikonfirmasi, body hanya completion_note", async ({ page }) => {
  const calls = await mock(page)
  await open(page, "/admin/pengembalian-dana")
  await page.getByRole("button", { name: /^Periksa pengembalian dana/ }).click()
  const sheet = page.getByRole("dialog", { name: /Pengembalian dana JSN/ })
  await expect(sheet).toContainText("Termasuk biaya platform")
  await expect(sheet.getByRole("button", { name: "Periksa status" })).toHaveCount(0)
  await sheet.getByRole("button", { name: "Tandai selesai" }).click()
  await sheet.getByRole("button", { name: "Simpan dan tandai selesai" }).click()
  await expect(sheet).toContainText("Tulis catatan transfer")
  await sheet.getByRole("textbox", { name: "Catatan transfer" }).fill("abc")
  await sheet.getByRole("button", { name: "Simpan dan tandai selesai" }).click()
  await expect(sheet).toContainText("Catatan minimal 5 karakter")
  expect(calls.completes).toHaveLength(0)

  await sheet.getByRole("textbox", { name: "Catatan transfer" }).fill("BCA ref 123456, 6 Des")
  await sheet.getByRole("button", { name: "Simpan dan tandai selesai" }).click()
  const confirm = page.getByRole("alertdialog", { name: "Tandai pengembalian dana selesai?" })
  await confirm.getByRole("button", { name: "Tandai selesai" }).click()
  await expect(page.getByText("Pengembalian dana ditandai selesai")).toBeVisible()
  expect(calls.completes).toEqual([{ completion_note: "BCA ref 123456, 6 Des" }])
  await expect(sheet).toContainText("Transfer manual admin")
  await expect(sheet).toContainText("BCA ref 123456, 6 Des")
})

test("periksa status tanpa dialog, toast per hasil; 409 tampil sebagai pesan", async ({ page }) => {
  let outcome = "NOT_FOUND"
  const calls = await mock(page, {
    sync: (route, id) =>
      outcome === "CONFLICT"
        ? fail(route, 409, "REFUND_STATE_CONFLICT")
        : ok(route, { refund: refund(id, { payment_method: "FAKE", status: "PROCESSING", xendit_refund_id: "rfd-uji-1" }), sync: { gateway_status: null, outcome, message: null } }),
  })
  await open(page, "/admin/pengembalian-dana?status=PROCESSING")
  await page.getByRole("button", { name: /^Periksa pengembalian dana/ }).click()
  const sheet = page.getByRole("dialog", { name: /Pengembalian dana JSN/ })
  await expect(sheet).toContainText("Simulasi (uji)")
  await expect(sheet).toContainText("rfd-uji-1")
  await expect(sheet.getByRole("button", { name: "Tandai selesai" })).toHaveCount(0)
  await sheet.getByRole("button", { name: "Periksa status" }).click()
  await expect(page.getByText("Belum ditemukan di gateway. Coba lagi sebentar.")).toBeVisible()
  outcome = "CONFLICT"
  await sheet.getByRole("button", { name: "Periksa status" }).click()
  await expect(page.getByText(/Status pengembalian dana ini sudah berubah/)).toBeVisible()
  expect(calls.syncs).toHaveLength(2)
})

test("kosong dan galat", async ({ page }) => {
  await mock(page, { rows: [] })
  await open(page, "/admin/pengembalian-dana?status=FAILED")
  await expect(page.getByText("Tidak ada pengembalian dana yang gagal.")).toBeVisible()

  await page.unrouteAll({ behavior: "ignoreErrors" })
  await mock(page, { failList: true })
  await open(page, "/admin/pengembalian-dana")
  await expect(page.getByRole("button", { name: "Coba lagi" })).toBeVisible()
})

test("ringkasan /admin: kartu Pengembalian dana menghitung Diajukan dan Gagal", async ({ page }) => {
  await mock(page)
  await open(page, "/admin")
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Pengembalian dana" }) })
  await expect(card.getByRole("link", { name: /diajukan/ })).toHaveAttribute("href", "/admin/pengembalian-dana")
  await expect(card.getByRole("link", { name: /gagal, perlu transfer manual/ })).toHaveAttribute("href", "/admin/pengembalian-dana?status=FAILED")
  await expect(card.getByRole("link", { name: /gagal/ })).toContainText("1")
  await expect(page.getByRole("navigation", { name: "Menu area" }).getByRole("link", { name: "Pengembalian dana" })).toBeVisible()
})
