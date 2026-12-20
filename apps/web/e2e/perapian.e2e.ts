import { expect, test, type Page, type Route } from "@playwright/test"
import { fail, ME_ADMIN, ME_CLIENT, ME_OWNER, mockApi, ok, open, PROV, PROVIDER_DETAIL } from "./api-tiruan"

// W9c1: perapian hutang kecil frontend (usulan D389 sampai D400) dengan sesi dan API TIRUAN. Tidak ada yang
// ditulis ke API dev; satu-satunya bacaan API sungguhan adalah render server beranda di tes header (H138).

const L1 = "10000000-0000-4000-8000-000000000001"
const L2 = "10000000-0000-4000-8000-000000000002"
const ORDER = "40000000-0000-4000-8000-000000000001"
const REVIEW = "50000000-0000-4000-8000-000000000001"

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
})

// ---------------------------------------------------------------------------------------------------------------
// H229: lencana pelamar (usulan D396)
// ---------------------------------------------------------------------------------------------------------------

const applicant = (id: string) => ({
  id,
  display_name: `Pelamar ${id}`,
  is_owner: false,
  membership_status: "PENDING",
  accepts_assignments: true,
  is_available: false,
  listings: [],
  user: { id: `u-${id}`, full_name: `Pelamar ${id}` },
  experience_note: null,
  created_at: "2026-12-02T02:00:00.000Z",
  approved_at: null,
})

async function mockApplicants(page: Page, count: number) {
  return mockApi(page, {
    me: ME_OWNER,
    handlers: {
      "GET /providers/me/workers": (route, url) =>
        url.searchParams.get("membership_status") === "PENDING" ? ok(route, Array.from({ length: count }, (_, i) => applicant(`p${i}`))) : undefined,
    },
  })
}

test("H229: sidebar usaha memberi lencana jumlah pelamar pada Pekerja usaha", async ({ page }) => {
  const calls = await mockApplicants(page, 2)
  await open(page, "/usaha/pesanan")
  const link = page.getByRole("link", { name: /^Pekerja/ }).filter({ visible: true })
  await expect(link).toHaveAccessibleName(/^Pekerja\s*, 2 pelamar baru$/)
  expect(calls.all.some((u) => u.searchParams.get("membership_status") === "PENDING")).toBe(true)
})

test("H229: tanpa pelamar tidak ada lencana; usaha perorangan tidak bertanya", async ({ page }) => {
  await mockApplicants(page, 0)
  await open(page, "/usaha/pesanan")
  await expect(page.getByRole("link", { name: /^Pekerja/ }).filter({ visible: true })).toHaveAccessibleName("Pekerja")

  const solo = await mockApi(page, { me: { ...ME_OWNER, provider: { ...ME_OWNER.provider, provider_type: "INDIVIDUAL" } } })
  await open(page, "/usaha/pesanan")
  expect(solo.all.some((u) => u.searchParams.get("membership_status") === "PENDING")).toBe(false)
})

// ---------------------------------------------------------------------------------------------------------------
// H198: rekening dari pencairan terakhir (usulan D397)
// ---------------------------------------------------------------------------------------------------------------

const withdrawal = (id: string, status: string, bank: string, number: string, name: string, created: string) => ({
  id,
  amount: 100000,
  admin_fee: 5000,
  net_amount: 95000,
  bank_code: bank,
  bank_account_number: number,
  bank_account_name: name,
  status,
  failure_code: status === "FAILED" ? "INVALID_DESTINATION" : null,
  rejection_reason: null,
  reviewed_at: null,
  completed_at: status === "COMPLETED" ? created : null,
  reversed_at: null,
  created_at: created,
})

async function mockWallet(page: Page, history: unknown[]) {
  return mockApi(page, {
    me: ME_OWNER,
    handlers: {
      "GET /providers/me/wallet": (route) => ok(route, { balance_available: 500000, balance_pending: 0, currency: "IDR" }),
      "GET /settings": (route) =>
        ok(route, {
          withdrawal_min_amount: 50000,
          withdrawal_admin_fee: 5000,
          order_message_max_length: 1000,
          dispute_evidence_max_size_mb: 5,
          kyc_document_max_size_mb: 5,
          listing_faq_max_items: 10,
        }),
      "GET /providers/me/withdrawals": (route) => ok(route, history, { page: 1, limit: 10, total: history.length }),
    },
  })
}

test("H198: rekening diisi dari pencairan terbaru yang tidak gagal; nominal tetap kosong", async ({ page }) => {
  await mockWallet(page, [
    withdrawal("wd2", "FAILED", "ID_BNI", "9999000011", "Rekening Salah", "2026-12-05T02:00:00.000Z"),
    withdrawal("wd1", "COMPLETED", "ID_BCA", "1234567890", "Uji Perapian", "2026-12-01T02:00:00.000Z"),
  ])
  await open(page, "/usaha/saldo")
  await page.getByRole("button", { name: "Tarik saldo" }).click()
  const form = page.getByRole("form", { name: "Tarik saldo" })
  await expect(form.getByLabel("Nomor rekening")).toHaveValue("1234567890")
  await expect(form.getByLabel("Nama pemilik rekening")).toHaveValue("Uji Perapian")
  await expect(form.getByRole("combobox", { name: "Bank tujuan" })).toHaveText("BCA")
  await expect(form.getByText("Diisi dari pencairan terakhir. Ubah kalau perlu.")).toBeVisible()
  await expect(form.getByLabel(/^Nominal/)).toHaveValue("")
})

test("H198: tanpa riwayat pencairan rekening kosong", async ({ page }) => {
  await mockWallet(page, [])
  await open(page, "/usaha/saldo")
  await page.getByRole("button", { name: "Tarik saldo" }).click()
  const form = page.getByRole("form", { name: "Tarik saldo" })
  await expect(form.getByLabel("Nomor rekening")).toHaveValue("")
  await expect(form.getByText("Diisi dari pencairan terakhir.", { exact: false })).toHaveCount(0)
})

// ---------------------------------------------------------------------------------------------------------------
// H216: filter jasa /admin/ulasan (usulan D398)
// ---------------------------------------------------------------------------------------------------------------

const adminReview = (id: string, listingId: string, title: string) => ({
  id,
  order_id: ORDER,
  order_number: `JSN-${id}`,
  listing_id: listingId,
  listing_title: title,
  provider_profile_id: PROV,
  client_id: "c1",
  client_name: `Pelanggan ${id}`,
  reviewer_name: "P***",
  rating: 4,
  comment: "Rapi dan tepat waktu.",
  provider_reply: null,
  provider_replied_at: null,
  is_visible: true,
  created_at: "2026-12-03T02:00:00.000Z",
})
const REVIEWS = [adminReview("r1", L1, "Servis Listrik Rumah"), adminReview("r2", L2, "Pasang Stop Kontak")]

test("H216: Hanya ulasan jasa ini menyaring lewat ?jasa=, chip menghapus filter", async ({ page }) => {
  const calls = await mockApi(page, {
    me: ME_ADMIN,
    handlers: {
      "GET /admin/reviews": (route, url) => {
        const id = url.searchParams.get("listing_id")
        const rows = id ? REVIEWS.filter((r) => r.listing_id === id) : REVIEWS
        return ok(route, rows, { page: 1, limit: 20, total: rows.length })
      },
    },
  })
  const reviewCalls = () => calls.all.filter((u) => u.pathname.endsWith("/admin/reviews"))
  await open(page, "/admin/ulasan?halaman=1")
  await page.getByRole("button", { name: /Periksa ulasan Pelanggan r1/ }).click()
  await page.getByRole("button", { name: "Hanya ulasan jasa ini" }).click()

  await expect(page).toHaveURL(new RegExp(`/admin/ulasan\\?jasa=${L1}$`))
  await expect.poll(() => reviewCalls().at(-1)?.searchParams.get("listing_id")).toBe(L1)
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(page.getByRole("row")).toHaveCount(2)
  await page.getByRole("button", { name: "Hapus filter Jasa: Servis Listrik Rumah" }).click()

  await expect(page).toHaveURL(/\/admin\/ulasan$/)
  // Daftar tanpa filter diambil dari cache yang sama (kunci tanpa listingId), jadi cukup barisnya kembali.
  await expect(page.getByRole("row")).toHaveCount(3)
  await expect(page.getByRole("heading", { name: "Ulasan", level: 1 })).toBeFocused()
})

// ---------------------------------------------------------------------------------------------------------------
// H215: 422 laporan diarahkan ke isian tanggal
// ---------------------------------------------------------------------------------------------------------------

test("H215: 422 rentang dari server tampil di Sampai tanggal, bukan sebagai galat halaman", async ({ page }) => {
  await mockApi(page, {
    me: ME_ADMIN,
    handlers: {
      "GET /admin/reports/transactions": (route) =>
        fail(route, 422, "VALIDATION_ERROR", [{ path: "to", message: "Rentang paling panjang 366 hari" }]),
    },
  })
  await open(page, "/admin/laporan?laporan=transaksi&dari=2026-01-01&sampai=2026-01-31")
  await expect(page.getByText("Rentang paling panjang 366 hari")).toBeVisible()
  await expect(page.getByLabel("Sampai tanggal")).toHaveAttribute("aria-invalid", "true")
  await expect(page.getByRole("button", { name: "Coba lagi" })).toHaveCount(0)
})

// ---------------------------------------------------------------------------------------------------------------
// H236: ulasan pelanggan dan balasan di detail pesanan usaha (usulan D400)
// ---------------------------------------------------------------------------------------------------------------

const review = (reply: string | null) => ({
  id: REVIEW,
  rating: 5,
  comment: "Teknisinya datang tepat waktu dan rapi.",
  provider_reply: reply,
  provider_replied_at: reply ? "2026-12-08T03:00:00.000Z" : null,
  created_at: "2026-12-07T03:00:00.000Z",
  is_visible: true,
})

const completedOrder = (rev: unknown) => ({
  id: ORDER,
  order_number: "JSN-20261205-0001",
  status: "COMPLETED",
  booking_mode: "SCHEDULED",
  scheduled_at: "2026-12-05T02:00:00.000Z",
  depart_available_at: null,
  client_id: "c1",
  client_name: "Pelanggan Uji",
  provider: { id: PROV, business_name: "Usaha Uji Perapian", provider_type: "BUSINESS" },
  listing: { id: L1, title: "Servis Listrik Rumah" },
  assigned_worker: { id: "w-made", name: "Made Pekerja" },
  crew: [],
  service: { address: "Jl. Pelanggan No. 2", latitude: -8.66, longitude: 115.22, notes: null, location_source: "SAVED_ADDRESS", location_accuracy_m: null },
  duration_minutes: 60,
  attributes: {},
  price: { listing_base_amount: 75000, options: [], options_amount: 0, total_amount: 75000, platform_fee: 7500, provider_earning: 67500 },
  response_deadline_at: null,
  payment_deadline_at: null,
  payment: { status: "PAID", amount: 75000, invoice_url: null, expires_at: null, paid_at: "2026-12-04T02:00:00.000Z" },
  accepted_at: "2026-12-04T01:00:00.000Z",
  paid_at: "2026-12-04T02:00:00.000Z",
  started_at: "2026-12-05T02:10:00.000Z",
  completed_at: "2026-12-05T03:10:00.000Z",
  settlement_due_at: "2026-12-06T03:10:00.000Z",
  verification_expires_at: null,
  verification_locked_until: null,
  verification_attempts_left: null,
  dispute: null,
  refund: null,
  late_payment: null,
  has_review: rev !== null,
  review: rev,
  review_deadline_at: null,
  cancelled_at: null,
  cancelled_by: null,
  cancellation_reason: null,
  created_at: "2026-12-04T00:00:00.000Z",
  updated_at: "2026-12-07T03:00:00.000Z",
})

async function mockOrder(page: Page, replyResponder: (route: Route, state: { reply: string | null }) => Promise<void>) {
  const state = { reply: null as string | null }
  const calls = await mockApi(page, {
    me: ME_OWNER,
    handlers: {
      [`GET /orders/${ORDER}`]: (route) => ok(route, completedOrder(review(state.reply))),
      [`POST /providers/me/reviews/${REVIEW}/reply`]: (route) => replyResponder(route, state),
    },
  })
  return calls
}

test("H236: pemilik membaca ulasan pelanggan lalu membalas sekali", async ({ page }) => {
  const calls = await mockOrder(page, (route, state) => {
    state.reply = (route.request().postDataJSON() as { reply: string }).reply
    return ok(route, review(state.reply))
  })
  await open(page, `/usaha/pesanan/${ORDER}`)
  const card = page.getByRole("region", { name: "Ulasan pelanggan" })
  await expect(card).toContainText("Teknisinya datang tepat waktu dan rapi.")

  await card.getByRole("button", { name: "Kirim balasan" }).click()
  await expect(card.getByText("Tulis balasanmu dulu")).toBeVisible()
  expect(calls.bodies[`POST /providers/me/reviews/${REVIEW}/reply`]).toBeUndefined()

  await card.getByLabel("Balas ulasan").fill("  Terima kasih, sampai jumpa lagi.  ")
  await card.getByRole("button", { name: "Kirim balasan" }).click()
  await expect(card.getByText("Balasanmu")).toBeVisible()
  await expect(card).toContainText("Terima kasih, sampai jumpa lagi.")
  await expect(card.getByLabel("Balas ulasan")).toHaveCount(0)
  expect(calls.bodies[`POST /providers/me/reviews/${REVIEW}/reply`]).toEqual([{ reply: "Terima kasih, sampai jumpa lagi." }])
})

test("H236: sudah dibalas dari tab lain → pesan REVIEW_ALREADY_REPLIED", async ({ page }) => {
  await mockOrder(page, (route) => fail(route, 409, "REVIEW_ALREADY_REPLIED"))
  await open(page, `/usaha/pesanan/${ORDER}`)
  const card = page.getByRole("region", { name: "Ulasan pelanggan" })
  await card.getByLabel("Balas ulasan").fill("Terima kasih.")
  await card.getByRole("button", { name: "Kirim balasan" }).click()
  await expect(card.getByText("Ulasan ini sudah dibalas.")).toBeVisible()
})

// ---------------------------------------------------------------------------------------------------------------
// H220: tombol simpan profil hanya saat ada perubahan (usulan D395)
// ---------------------------------------------------------------------------------------------------------------

test("H220: Simpan perubahan baru muncul setelah ada isian yang berubah", async ({ page }) => {
  await mockApi(page, { me: ME_OWNER, handlers: { "GET /providers/me": (route) => ok(route, PROVIDER_DETAIL) } })
  await open(page, "/usaha/profil")
  const form = page.getByRole("form", { name: "Data usaha" })
  await expect(form.getByText("Ubah isian di atas untuk menyimpan perubahan.")).toBeVisible()
  await expect(form.getByRole("button", { name: "Simpan perubahan" })).toHaveCount(0)

  await form.getByLabel(/^Nama usaha/).fill("Usaha Uji Perapian Baru")
  await expect(form.getByRole("button", { name: "Simpan perubahan" })).toBeVisible()
  await form.getByLabel(/^Nama usaha/).fill(PROVIDER_DETAIL.business_name)
  await expect(form.getByRole("button", { name: "Simpan perubahan" })).toHaveCount(0)
})

// ---------------------------------------------------------------------------------------------------------------
// H165: Select tanggal dan jam di formulir pesan (usulan D392)
// ---------------------------------------------------------------------------------------------------------------

const ORDER_LISTING = {
  id: L1,
  subcategory: { id: "sub-1", name: "Tukang Listrik" },
  provider: { id: "60000000-0000-4000-8000-000000000099", display_name: "Usaha Lain", business_name: "Usaha Lain", provider_type: "BUSINESS", rating_average: 0, rating_count: 0 },
  title: "Servis Listrik Rumah",
  description: null,
  price: 75000,
  price_unit: "PER_JOB",
  estimated_duration_minutes: 60,
  attributes: {},
  supports_scheduled: true,
  supports_available_now: false,
  rating_average: 0,
  rating_count: 0,
  order_count: 0,
  photos: [],
  faqs: [],
  option_prices: [],
  reviews: [],
  created_at: "2026-12-01T00:00:00.000Z",
  updated_at: "2026-12-01T00:00:00.000Z",
}

test("H165: tanggal dan jam dipilih dari daftar berbahasa Indonesia; jam yang lewat hari ini nonaktif", async ({ page }) => {
  await mockApi(page, {
    me: ME_CLIENT,
    handlers: {
      [`GET /listings/${L1}`]: (route) => ok(route, ORDER_LISTING),
      "GET /users/me/addresses": (route) =>
        ok(route, [
          {
            id: "a1", label: "Rumah", address_line: "Jl. Pelanggan No. 2", district: null, city: "Denpasar", province: "Bali", postal_code: null,
            latitude: -8.66, longitude: 115.22, is_default: true, created_at: "2026-11-01T00:00:00.000Z", updated_at: "2026-11-01T00:00:00.000Z",
          },
        ]),
    },
  })
  await open(page, `/pesan/${L1}`)
  const date = page.getByRole("combobox", { name: "Tanggal" })
  const time = page.getByRole("combobox", { name: "Jam" })
  await expect(date).toHaveText("Pilih tanggal…")

  await date.click()
  const dates = page.getByRole("option")
  await expect(dates).toHaveCount(30)
  await expect(dates.first()).toContainText("(hari ini)")
  await expect(dates.nth(1)).toContainText("(besok)")
  await dates.first().click()

  await time.click()
  await expect(page.getByRole("option")).toHaveCount(96)
  await expect(page.getByRole("option", { name: "00.00" })).toHaveAttribute("aria-disabled", "true")
  await page.keyboard.press("Escape")

  await date.click()
  await page.getByRole("option").nth(1).click()
  await time.click()
  await expect(page.getByRole("option", { name: "00.00" })).not.toHaveAttribute("aria-disabled", "true")
  await page.getByRole("option", { name: "10.15" }).click()
  await expect(time).toHaveText("10.15")
})

// ---------------------------------------------------------------------------------------------------------------
// H138: header saat sesi tertunda (usulan D389)
// ---------------------------------------------------------------------------------------------------------------

test("H138: API tidak terjangkau saat bootstrap → Coba lagi, bukan Masuk; berhasil → menu akun", async ({ page }) => {
  let up = false
  // Seluruh /api/v1 di browser ditiru; route refresh di bawah didaftarkan belakangan, jadi didahulukan.
  await mockApi(page, { me: ME_CLIENT })
  await page.route("**/api/session/refresh", (route) =>
    up
      ? route.fulfill({ json: { success: true, data: { access_token: "uji", expires_in: 900 } } })
      : route.fulfill({ status: 503, json: { success: false, error: { code: "SERVICE_UNAVAILABLE", message: "x", details: [] } } }),
  )
  await open(page, "/")
  const header = page.getByRole("banner")
  const retry = header.getByRole("button", { name: "Layanan sedang tidak tersedia. Coba lagi" })
  await expect(retry).toBeVisible()
  await expect(header.getByRole("link", { name: "Masuk" })).toHaveCount(0)

  await retry.click()
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Layanan sedang tidak tersedia" })).toBeVisible()

  up = true
  await retry.click()
  await expect(retry).toHaveCount(0)
  await expect(header.getByRole("link", { name: "Masuk" })).toHaveCount(0)
})

// ---------------------------------------------------------------------------------------------------------------
// H151 + H188: toast di atas dialog yang menjadi sheet bawah di HP (usulan D393)
// ---------------------------------------------------------------------------------------------------------------

test("H151: di 390 px toast pindah ke atas selama dialog terbuka, kembali ke bawah setelahnya", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const address = (id: string, label: string, isDefault: boolean) => ({
    id, label, address_line: `Jl. ${label} No. 1`, district: null, city: "Denpasar", province: "Bali", postal_code: null,
    latitude: -8.66, longitude: 115.22, is_default: isDefault, created_at: "2026-11-01T00:00:00.000Z", updated_at: "2026-11-01T00:00:00.000Z",
  })
  await mockApi(page, {
    me: ME_CLIENT,
    handlers: {
      "GET /users/me/addresses": (route) => ok(route, [address("a1", "Rumah", true), address("a2", "Kantor", false)]),
      "PATCH /users/me/addresses/a2": (route) => ok(route, address("a2", "Kantor", true)),
    },
  })
  await open(page, "/akun/alamat")
  await page.getByRole("button", { name: "Aksi alamat Kantor" }).click()
  await page.getByRole("menuitem", { name: "Jadikan utama" }).click()
  const toast = page.locator("[data-sonner-toast]").filter({ hasText: "jadi alamat utama" })
  await expect(toast).toBeVisible()
  const before = (await toast.boundingBox())!
  expect(before.y).toBeGreaterThan(844 / 2)

  await page.getByRole("button", { name: "Aksi alamat Rumah" }).click()
  await page.getByRole("menuitem", { name: "Hapus" }).click()
  const dialog = page.getByRole("alertdialog")
  await expect(dialog).toBeVisible()
  await expect.poll(async () => (await toast.boundingBox())?.y ?? 999).toBeLessThan(844 / 2)
  const dialogBox = (await dialog.boundingBox())!
  const toastBox = (await toast.boundingBox())!
  expect(toastBox.y + toastBox.height).toBeLessThanOrEqual(dialogBox.y)
})

// ---------------------------------------------------------------------------------------------------------------
// H230: Usulkan pilihan untuk Spesifikasi berbentuk daftar (usulan D399)
// ---------------------------------------------------------------------------------------------------------------

test("H230: isian Spesifikasi SELECT punya tautan Usulkan pilihan, NUMBER tidak", async ({ page }) => {
  const id = "5f0c1d2e-3a4b-4c5d-8e6f-7a8b9c0d1e2f"
  const attr = (key: string, label: string, type: string, extra: Record<string, unknown> = {}) => ({
    id: `attr-${key}`, subcategory_id: "sub-1", attribute_key: key, label, data_type: type, attribute_role: "SPEC", pricing_mode: "NONE",
    options: null, validation_rule: null, unit: null, is_required: false, is_active: true, is_filterable: false, display_order: 1, ...extra,
  })
  await mockApi(page, {
    me: ME_OWNER,
    handlers: {
      [`GET /providers/me/listings/${id}`]: (route) =>
        ok(route, { ...ORDER_LISTING, id, status: "DRAFT", attributes_need_update: false, workers: [], option_prices: [] }),
      "GET /subcategories/sub-1/attributes": (route) =>
        ok(route, [attr("merek", "Merek", "SELECT", { options: [{ value: "Panasonic", is_active: true, duration_minutes: null }] }), attr("daya", "Daya", "NUMBER", { unit: "watt" })]),
    },
  })
  await open(page, `/usaha/jasa/${id}`)
  // Editor berlangkah (R5, usulan D437): Spesifikasi ada di langkah Info jasa.
  await page.getByRole("navigation", { name: "Langkah jasa" }).getByRole("button", { name: /^Langkah 1,/ }).click()
  const links = page.getByRole("link", { name: /^Usulkan pilihan/ }).filter({ visible: true })
  await expect(links).toHaveCount(1)
  await expect(links).toHaveAccessibleName("Usulkan pilihan untuk Merek")
  const href = new URL((await links.getAttribute("href"))!, "http://localhost:3100")
  expect(href.pathname).toBe("/usaha/usulan")
  expect(href.searchParams.get("sub")).toBe("sub-1")
  expect(href.searchParams.get("isian")).toBe("merek")
  expect(href.searchParams.get("jenis")).toBeTruthy()
})

// ---------------------------------------------------------------------------------------------------------------
// H174: galeri /dev/ui
// ---------------------------------------------------------------------------------------------------------------

test("H174: /dev/ui memuat peraga komponen pesanan bersama tanpa galat konsol", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()))
  await page.route("**/socket.io/**", () => undefined)
  await open(page, "/dev/ui")
  for (const title of ["Banner status", "Hitung mundur", "Bar aksi pesanan", "Riwayat pesanan dan lonceng notifikasi", "Tab status"]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible()
  }
  expect(errors.filter((e) => !/Failed to load resource|favicon/.test(e))).toEqual([])
})
