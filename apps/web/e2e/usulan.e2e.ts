import { expect, test, type Page, type Route } from "@playwright/test"

// Usulan taksonomi (W4c tahap 2) dengan sesi dan API TIRUAN (page.route): tanpa login, tanpa menulis data.
// Tiga jenis usulan, prefill dari tautan editor jasa, galat 422 dan 429, daftar Usulanku, dan H136.

const CORS = {
  "access-control-allow-origin": "http://localhost:3100",
  "access-control-allow-credentials": "true",
  "access-control-allow-headers": "content-type,authorization",
  "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
}
const K1 = "20000000-0000-4000-8000-000000000001"
const K2 = "20000000-0000-4000-8000-000000000002"
const S1 = "30000000-0000-4000-8000-000000000001"
const LISTING_ID = "5f0c1d2e-3a4b-4c5d-8e6f-7a8b9c0d1e2f"

const category = (id: string, name: string, order: number) => ({
  id, name, slug: name.toLowerCase().replace(/\s+/g, "-"), description: null, icon_name: null, icon_url: null, display_order: order, is_active: true,
})
const CATEGORIES = [category(K1, "Uji Kategori", 1), category(K2, "Servis Rumah", 2)]
const SUBCATEGORIES = [
  { id: S1, category_id: K1, name: "Uji Layanan", slug: "uji-layanan", description: null, suggested_price_min: null, suggested_price_max: null,
    estimated_duration_minutes: null, display_order: 1, is_active: true },
]
const attribute = (key: string, label: string, extra: Record<string, unknown>) => ({
  id: `a-${key}`, subcategory_id: S1, attribute_key: key, label, unit: null, validation_rule: null, is_required: false, is_active: true,
  is_filterable: true, display_order: 1, options: null, ...extra,
})
const ATTRIBUTES = [
  attribute("paket", "Paket", {
    data_type: "SELECT", attribute_role: "OPTION", pricing_mode: "FLAT_PER_OPTION",
    options: [{ value: "Dasar", is_active: true, duration_minutes: null }, { value: "Lengkap", is_active: true, duration_minutes: null }],
  }),
  attribute("luas", "Luas", { data_type: "NUMBER", attribute_role: "SPEC", pricing_mode: "NONE", display_order: 2 }),
]

const request = (extra: Record<string, unknown>) => ({
  id: "r-x", request_type: "NEW_SUBCATEGORY", status: "PENDING", provider: { id: "prov", name: "Uji" }, category: null, subcategory: null,
  attribute_key: null, attribute_label: null, proposed_name: "Uji", work_description: null, price_factors: null, common_questions: null, duration_min_minutes: null,
  duration_max_minutes: null, booking_mode_suggestion: null, market_price_min: null, market_price_max: null, proposed_role: null,
  proposed_data_type: null, affects_price: null, proposed_options: null, reason: null, admin_note: null, resulting_id: null, reviewed_at: null,
  created_at: "2026-12-06T02:00:00.000Z", ...extra,
})

type Responder = (route: Route, body: unknown) => Promise<void> | void
const ok = (route: Route, data: unknown, meta?: unknown) => route.fulfill({ headers: CORS, json: { success: true, data, ...(meta ? { meta } : {}) } })
const fail = (route: Route, status: number, code: string, details: unknown[] = []) =>
  route.fulfill({ status, headers: CORS, json: { success: false, error: { code, message: code, details } } })

async function mock(page: Page, opts: { mine?: () => unknown[]; actions?: Record<string, Responder>; listing?: unknown } = {}) {
  await page.context().addCookies([{ name: "jasana_sesi", value: "1", url: "http://localhost:3100" }])
  await page.route("**/api/session/refresh", (route) => route.fulfill({ json: { success: true, data: { access_token: "uji", expires_in: 900 } } }))
  await page.route("**/socket.io/**", () => undefined)
  await page.route("**/api/v1/**", (route: Route) => {
    const req = route.request()
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS })
    const path = new URL(req.url()).pathname.replace(/^\/api\/v1/, "")
    const action = opts.actions?.[`${req.method()} ${path}`]
    if (action) return action(route, req.postDataJSON())
    if (path === "/auth/me")
      return ok(route, {
        id: "u1", full_name: "Uji", email: "uji@contoh.id", pending_email: null, phone: "+6281234567890", role: "CLIENT", avatar_url: null,
        email_verified: true, email_verified_at: "2026-11-01T00:00:00.000Z", created_at: "2026-11-01T00:00:00.000Z",
        provider: { id: "prov", provider_type: "BUSINESS", verification_status: "VERIFIED" },
        worker: { id: "w1", provider_profile_id: "prov", is_owner: true },
      })
    if (path === "/providers/me") return ok(route, { id: "prov", provider_type: "BUSINESS", verification_status: "VERIFIED", documents: [], missing_documents: [] })
    if (path === "/categories") return ok(route, CATEGORIES)
    if (path === `/categories/${K1}/subcategories`) return ok(route, SUBCATEGORIES)
    if (path === `/subcategories/${S1}/attributes`) return ok(route, ATTRIBUTES)
    if (path === "/taxonomy-requests/mine") {
      const rows = opts.mine?.() ?? []
      return ok(route, rows, { page: 1, limit: 10, total: rows.length })
    }
    if (opts.listing && path === `/providers/me/listings/${LISTING_ID}`) return ok(route, opts.listing)
    return ok(route, [], { page: 1, limit: 20, total: 0 })
  })
}

async function open(page: Page, url: string) {
  await page.goto(url, { waitUntil: "load" })
  await page.waitForTimeout(2000)
}

async function pick(page: Page, scope: ReturnType<Page["getByRole"]>, label: string, option: string) {
  await scope.getByRole("combobox", { name: label, exact: true }).click()
  await page.getByRole("option", { name: option, exact: true }).click()
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
})

test("daftar kosong, lalu usulan jenis jasa baru terkirim dengan isian yang diketik saja", async ({ page }) => {
  const posted: unknown[] = []
  await mock(page, {
    mine: () => (posted.length ? [request({ id: "r-new", proposed_name: "Servis Mesin Jahit", category: { id: K1, name: "Uji Kategori" } })] : []),
    actions: { "POST /taxonomy-requests": (route, body) => (posted.push(body), ok(route, request({ id: "r-new" }))) },
  })
  await open(page, "/usaha/usulan")
  await expect(page.getByText("Belum ada usulan")).toBeVisible()
  await page.getByRole("button", { name: "Buat usulan" }).first().click()
  const sheet = page.getByRole("dialog", { name: "Buat usulan" })
  // Dialog di tengah (usulan D440), bukan Sheet yang menempel di tepi kanan.
  const box = (await sheet.boundingBox())!
  const width = page.viewportSize()!.width
  expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(4)
  expect(box.width).toBeLessThan(width)
  await sheet.getByRole("button", { name: "Kirim usulan" }).click()
  await expect(sheet).toContainText("Pilih jenis usulan")
  await sheet.getByRole("radio", { name: /Jenis jasa baru/ }).check()
  await sheet.getByRole("button", { name: "Kirim usulan" }).click()
  await expect(sheet).toContainText("Pilih kategori")
  await expect(sheet).toContainText("Tulis nama jenis jasanya")
  await expect(sheet).toContainText("Ceritakan pekerjaan yang dilakukan")

  await pick(page, sheet, "Kategori", "Uji Kategori")
  await sheet.getByRole("textbox", { name: "Nama jenis jasa" }).fill("Servis Mesin Jahit")
  await sheet.getByRole("textbox", { name: "Pekerjaan yang dilakukan" }).fill("Bongkar, bersihkan, dan setel ulang.")
  await sheet.getByRole("textbox", { name: "Lama pengerjaan tersingkat (menit)" }).fill("30")
  await sheet.getByRole("textbox", { name: "Harga pasar terendah (rupiah)" }).fill("200000")
  await sheet.getByRole("textbox", { name: "Harga pasar tertinggi (rupiah)" }).fill("100000")
  await sheet.getByRole("button", { name: "Kirim usulan" }).click()
  await expect(sheet).toContainText("Harga tertinggi tidak boleh di bawah yang terendah")
  expect(posted).toHaveLength(0)
  await sheet.getByRole("textbox", { name: "Harga pasar tertinggi (rupiah)" }).fill("300000")
  await pick(page, sheet, "Cara pesan yang cocok", "Terjadwal dan Sekarang")
  await sheet.getByRole("button", { name: "Kirim usulan" }).click()
  await expect(sheet).toBeHidden()
  expect(posted[0]).toEqual({
    request_type: "NEW_SUBCATEGORY",
    category_id: K1,
    proposed_name: "Servis Mesin Jahit",
    work_description: "Bongkar, bersihkan, dan setel ulang.",
    duration_min_minutes: 30,
    market_price_min: 200000,
    market_price_max: 300000,
    booking_mode_suggestion: "BOTH",
  })
  await expect(page.getByText("Usulan terkirim. Admin akan meninjaunya.")).toBeVisible()
  const row = page.getByRole("article", { name: "Jenis jasa baru: Servis Mesin Jahit" })
  await expect(row).toContainText("Menunggu")
  await expect(row).toContainText("Di kategori Uji Kategori")
})

test("prefill dari tautan editor: kategori dicari dari sub-kategori; 422 dan 429 ditampilkan; Batal membersihkan URL", async ({ page }) => {
  let attempts = 0
  await mock(page, {
    actions: {
      "POST /taxonomy-requests": (route) => {
        attempts += 1
        return attempts === 1
          ? fail(route, 422, "VALIDATION_ERROR", [{ path: "proposed_name", message: "Pilihan ini sudah ada" }])
          : fail(route, 429, "TAXONOMY_REQUEST_LIMIT")
      },
    },
  })
  await open(page, `/usaha/usulan?jenis=pilihan&sub=${S1}&isian=paket`)
  const sheet = page.getByRole("dialog", { name: "Buat usulan" })
  await expect(sheet.getByRole("radio", { name: /Nilai pilihan baru/ })).toBeChecked()
  await expect(sheet.getByRole("combobox", { name: "Kategori", exact: true })).toHaveText("Uji Kategori")
  await expect(sheet.getByRole("combobox", { name: "Sub-kategori" })).toHaveText("Uji Layanan")
  await expect(sheet.getByRole("combobox", { name: "Isian" })).toHaveText("Paket")
  await expect(sheet).toContainText("Dasar, Lengkap")

  await sheet.getByRole("textbox", { name: "Nilai baru" }).fill("Dasar")
  await sheet.getByRole("button", { name: "Kirim usulan" }).click()
  await expect(sheet).toContainText("Nilai ini sudah ada di daftar pilihan.")
  await sheet.getByRole("textbox", { name: "Nilai baru" }).fill("Premium")
  await sheet.getByRole("button", { name: "Kirim usulan" }).click()
  await expect(sheet.getByRole("alert").first()).toContainText("Kamu sudah punya 3 usulan yang menunggu")

  await sheet.getByRole("button", { name: "Batal" }).click()
  await expect(sheet).toBeHidden()
  await expect.poll(() => new URL(page.url()).search).toBe("")
})

test("isian baru: isian yang sudah ada tampil, alasan wajib, gambaran opsional ikut terkirim", async ({ page }) => {
  const posted: unknown[] = []
  await mock(page, { actions: { "POST /taxonomy-requests": (route, body) => (posted.push(body), ok(route, request({}))) } })
  await open(page, "/usaha/usulan")
  await page.getByRole("button", { name: "Buat usulan" }).first().click()
  const sheet = page.getByRole("dialog", { name: "Buat usulan" })
  await sheet.getByRole("radio", { name: /Isian baru/ }).check()
  await pick(page, sheet, "Kategori", "Uji Kategori")
  await pick(page, sheet, "Sub-kategori", "Uji Layanan")
  await expect(sheet).toContainText("Paket (Pilihan), Luas (Spesifikasi)")
  await sheet.getByRole("textbox", { name: "Nama isian" }).fill("Jenis kain")
  await sheet.getByRole("button", { name: "Kirim usulan" }).click()
  await expect(sheet).toContainText("Ceritakan kenapa isian ini dibutuhkan")
  await sheet.getByRole("textbox", { name: "Kenapa isian ini dibutuhkan" }).fill("Cara membersihkan tiap kain berbeda.")
  await pick(page, sheet, "Memengaruhi harga", "Ya")
  await sheet.getByRole("button", { name: "Kirim usulan" }).click()
  await expect(sheet).toBeHidden()
  expect(posted[0]).toEqual({
    request_type: "NEW_ATTRIBUTE",
    subcategory_id: S1,
    proposed_name: "Jenis kain",
    reason: "Cara membersihkan tiap kain berbeda.",
    affects_price: true,
  })
})

test("daftar Usulanku: status, konteks dengan label isian, catatan admin, dan catatan D88", async ({ page }) => {
  await mock(page, {
    mine: () => [
      request({ id: "r1", request_type: "NEW_ATTRIBUTE_OPTION", subcategory: { id: S1, name: "Uji Layanan" }, attribute_key: "paket", attribute_label: "Paket layanan", proposed_name: "Premium" }),
      request({
        id: "r2", request_type: "NEW_ATTRIBUTE", status: "REJECTED", subcategory: { id: S1, name: "Uji Layanan" }, proposed_name: "Warna",
        admin_note: "Sudah tercakup isian Paket.", reviewed_at: "2026-12-06T04:00:00.000Z",
      }),
      request({
        id: "r3", status: "APPROVED", category: { id: K1, name: "Uji Kategori" }, proposed_name: "Servis Mesin Jahit",
        resulting_id: "sub-baru", reviewed_at: "2026-12-06T04:00:00.000Z",
      }),
    ],
  })
  await open(page, "/usaha/usulan")
  const option = page.getByRole("article", { name: "Nilai pilihan baru: Premium" })
  await expect(option).toContainText("Menunggu")
  // Usulan D384: label dari DTO usulan, bukan dari isian sub-kategori yang mungkin sudah nonaktif.
  await expect(option).toContainText("Untuk isian Paket layanan di Uji Layanan")
  const rejected = page.getByRole("article", { name: "Isian baru: Warna" })
  await expect(rejected).toContainText("Ditolak")
  await expect(rejected).toContainText("Catatan admin")
  await expect(rejected).toContainText("Sudah tercakup isian Paket.")
  await expect(rejected).toContainText("Diputus")
  const approved = page.getByRole("article", { name: "Jenis jasa baru: Servis Mesin Jahit" })
  await expect(approved).toContainText("Disetujui")
  await expect(approved).toContainText("bisa dipilih di editor jasa setelah diaktifkan")
})

test("formulir dibuang saat halaman ditinggal (D263)", async ({ page }) => {
  await mock(page)
  await open(page, "/usaha/usulan")
  await page.getByRole("button", { name: "Buat usulan" }).first().click()
  const sheet = page.getByRole("dialog", { name: "Buat usulan" })
  await sheet.getByRole("radio", { name: /Nilai pilihan baru/ }).check()
  await page.keyboard.press("Escape")
  await page.getByRole("link", { name: "Beranda" }).first().click()
  await page.waitForURL("**/usaha")
  await page.getByRole("link", { name: "Usulan" }).first().click()
  await page.waitForURL("**/usaha/usulan")
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await page.getByRole("button", { name: "Buat usulan" }).first().click()
  await expect(page.getByRole("dialog", { name: "Buat usulan" }).getByRole("radio", { name: /Nilai pilihan baru/ })).not.toBeChecked()
})

test("tautan Usulkan pilihan di editor jasa membuka formulir yang sudah terisi", async ({ page }) => {
  const listing = {
    id: LISTING_ID, subcategory: { id: S1, name: "Uji Layanan" },
    provider: { id: "prov", display_name: "Uji", business_name: "Uji", provider_type: "BUSINESS", rating_average: 0, rating_count: 0 },
    title: "Uji W4c", description: null, price: 75000, price_unit: "PER_JOB", estimated_duration_minutes: 60, attributes: {},
    supports_scheduled: true, supports_available_now: false, rating_average: 0, rating_count: 0, order_count: 0, photos: [], faqs: [],
    option_prices: [], created_at: "2026-12-06T00:00:00.000Z", updated_at: "2026-12-06T00:00:00.000Z", status: "DRAFT",
    attributes_need_update: false, workers: [],
  }
  await mock(page, { listing })
  await open(page, `/usaha/jasa/${LISTING_ID}`)
  // Editor berlangkah (R5, usulan D437): tautannya ada di langkah Pilihan dan harga.
  await page.getByRole("navigation", { name: "Langkah jasa" }).getByRole("button", { name: /^Langkah 2,/ }).click()
  const link = page.getByRole("link", { name: "Usulkan pilihan untuk Paket" })
  await expect(link).toHaveAttribute("href", `/usaha/usulan?jenis=pilihan&sub=${S1}&isian=paket`)
  await link.click()
  await page.waitForURL("**/usaha/usulan?**")
  const sheet = page.getByRole("dialog", { name: "Buat usulan" })
  await expect(sheet.getByRole("combobox", { name: "Isian" })).toHaveText("Paket")
})

test("H136: alamat yang salah di /usaha memakai 404 area, sidebar tetap ada", async ({ page }) => {
  await mock(page)
  await open(page, "/usaha/tidak-ada")
  await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Usulan" }).first()).toBeVisible()
})
