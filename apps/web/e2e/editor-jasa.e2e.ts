import { expect, test, type Page, type Route } from "@playwright/test"

// Editor jasa W4b dengan sesi dan API TIRUAN (page.route): tanpa login, tanpa menulis data. Memeriksa
// peringatan perubahan belum disimpan (usulan D362), isian yang dibuang setelah halaman ditinggal (D263), dan langkah
// editor dengan "Simpan dan lanjut" (R5, usulan D437).

const CORS = {
  "access-control-allow-origin": "http://localhost:3100",
  "access-control-allow-credentials": "true",
  "access-control-allow-headers": "content-type,authorization",
  "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
}
const ID = "5f0c1d2e-3a4b-4c5d-8e6f-7a8b9c0d1e2f"
const TYPED = "Judul uji yang belum disimpan"

const LISTING = {
  id: ID,
  subcategory: { id: "sub-1", name: "Tukang Listrik" },
  provider: { id: "prov", display_name: "Uji", business_name: "Uji", provider_type: "BUSINESS", rating_average: 0, rating_count: 0 },
  title: "Uji W4b Tukang Listrik",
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
  created_at: "2026-12-06T00:00:00.000Z",
  updated_at: "2026-12-06T00:00:00.000Z",
  status: "DRAFT",
  attributes_need_update: false,
  workers: [],
}

/** PATCH info jasa: berhasil memantulkan isian, atau gagal 500. Diatur per test. */
let patchFails = false
let patched: unknown[] = []

async function mockEditor(page: Page) {
  patchFails = false
  patched = []
  await page.context().addCookies([{ name: "jasana_sesi", value: "1", url: "http://localhost:3100" }])
  await page.route("**/api/session/refresh", (route) => route.fulfill({ json: { success: true, data: { access_token: "uji", expires_in: 900 } } }))
  await page.route("**/socket.io/**", () => undefined)
  await page.route("**/api/v1/**", (route: Route) => {
    const request = route.request()
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS })
    const path = new URL(request.url()).pathname.replace(/^\/api\/v1/, "")
    const ok = (data: unknown, meta?: unknown) => route.fulfill({ headers: CORS, json: { success: true, data, ...(meta ? { meta } : {}) } })
    if (path === "/auth/me")
      return ok({
        id: "u1", full_name: "Uji", email: "uji@contoh.id", pending_email: null, phone: "+6281234567890", role: "CLIENT", avatar_url: null,
        email_verified: true, email_verified_at: "2026-11-01T00:00:00.000Z", created_at: "2026-11-01T00:00:00.000Z",
        provider: { id: "prov", provider_type: "BUSINESS", verification_status: "VERIFIED" },
        worker: { id: "w1", provider_profile_id: "prov", is_owner: true },
      })
    if (path === "/providers/me") return ok({ id: "prov", provider_type: "BUSINESS", verification_status: "VERIFIED", documents: [], missing_documents: [] })
    if (path === `/providers/me/listings/${ID}` && request.method() === "PATCH") {
      patched.push(request.postDataJSON())
      if (patchFails)
        return route.fulfill({ status: 500, headers: CORS, json: { success: false, error: { code: "INTERNAL_ERROR", message: "x", details: [] } } })
      return ok({ ...LISTING, ...(request.postDataJSON() as object) })
    }
    if (path === `/providers/me/listings/${ID}`) return ok(LISTING)
    if (path === "/providers/me/listings") return ok([LISTING], { page: 1, limit: 20, total: 1 })
    if (path === "/subcategories/sub-1/attributes") return ok([])
    if (path === "/providers/me/workers") return ok([])
    return ok([], { page: 1, limit: 20, total: 0 })
  })
}

const stepButton = (page: Page, n: number) => page.getByRole("navigation", { name: "Langkah jasa" }).getByRole("button", { name: new RegExp(`^Langkah ${n},`) })

/** Draf tanpa pekerja (dan tanpa isian berharga, jadi syarat Pilihan terpenuhi) dibuka di langkah Pekerja. */
async function openInfo(page: Page) {
  await page.goto(`/usaha/jasa/${ID}`, { waitUntil: "load" })
  await page.getByRole("heading", { level: 2, name: "Pekerja" }).waitFor()
  await page.waitForTimeout(1500)
  await stepButton(page, 1).click()
  await expect(page.getByRole("heading", { level: 2, name: "Info jasa" })).toBeFocused()
}

async function typeTitle(page: Page) {
  await openInfo(page)
  await page.getByRole("textbox", { name: "Judul" }).fill(TYPED)
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await mockEditor(page)
})

test("tautan internal dicegat selama ada perubahan, lalu isian dibuang setelah ditinggal", async ({ page }) => {
  await typeTitle(page)
  const backLink = page.getByRole("link", { name: "Jasa saya", exact: true }).filter({ visible: true }).last()
  await backLink.click()
  const dialog = page.getByRole("alertdialog", { name: "Tinggalkan halaman ini?" })
  await expect(dialog).toContainText("Info jasa")
  expect(new URL(page.url()).pathname).toBe(`/usaha/jasa/${ID}`)

  await dialog.getByRole("button", { name: "Tetap di sini" }).click()
  await expect(page.getByRole("textbox", { name: "Judul" })).toHaveValue(TYPED)

  await backLink.click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Tinggalkan" }).click()
  await page.waitForURL((url) => url.pathname === "/usaha/jasa")
  // Halaman lama tetap terpasang tersembunyi (Cache Components), tapi isiannya sudah dibuang.
  await expect
    .poll(() => page.locator("input").evaluateAll((inputs, typed) => inputs.filter((i) => (i as HTMLInputElement).value === typed).length, TYPED))
    .toBe(0)
})

test("Ctrl+klik dan klik tengah tidak dicegat, pindah langkah juga tidak", async ({ page, context }) => {
  await typeTitle(page)
  const link = page.getByRole("link", { name: "Saldo" }).filter({ visible: true }).first()

  const opened = context.waitForEvent("page")
  await link.click({ modifiers: ["Control"] })
  await (await opened).close()
  await link.click({ button: "middle" })
  await stepButton(page, 5).click()
  // "Buka" di daftar syarat tayang pindah ke langkahnya, bukan tautan.
  await page.getByRole("button", { name: /^Buka/ }).first().click()

  await page.waitForTimeout(500)
  await expect(page.getByRole("alertdialog")).toHaveCount(0)
  expect(new URL(page.url()).pathname).toBe(`/usaha/jasa/${ID}`)
})

test("tanpa perubahan tidak ada dialog", async ({ page }) => {
  await openInfo(page)
  await page.getByRole("link", { name: "Jasa saya", exact: true }).filter({ visible: true }).last().click()
  await page.waitForURL((url) => url.pathname === "/usaha/jasa")
  await expect(page.getByRole("alertdialog")).toHaveCount(0)
})

// Usulan D390 (H221): tombol Back browser dicegat lewat satu entri riwayat sentinel.
async function fromList(page: Page) {
  await page.goto("/usaha/jasa", { waitUntil: "load" })
  await page.waitForTimeout(1000)
  await typeTitle(page)
}

test("Back browser dicegat: Tetap di sini menjaga isian, Back lagi tetap dicegat, Tinggalkan kembali ke halaman sebelumnya", async ({ page }) => {
  await fromList(page)
  const dialog = page.getByRole("alertdialog", { name: "Tinggalkan halaman ini?" })

  await page.goBack()
  await expect(dialog).toContainText("Info jasa")
  expect(new URL(page.url()).pathname).toBe(`/usaha/jasa/${ID}`)
  await dialog.getByRole("button", { name: "Tetap di sini" }).click()
  await expect(page.getByRole("textbox", { name: "Judul" })).toHaveValue(TYPED)

  await page.goBack()
  await expect(dialog).toBeVisible()
  expect(new URL(page.url()).pathname).toBe(`/usaha/jasa/${ID}`)
  await dialog.getByRole("button", { name: "Tinggalkan" }).click()
  await page.waitForURL((url) => url.pathname === "/usaha/jasa")
})

test("perubahan dikembalikan: sentinel dilepas, satu Back langsung keluar tanpa dialog", async ({ page }) => {
  await fromList(page)
  await page.getByRole("textbox", { name: "Judul" }).fill(LISTING.title)
  await page.waitForTimeout(800)
  await page.goBack()
  await page.waitForURL((url) => url.pathname === "/usaha/jasa")
  await expect(page.getByRole("alertdialog")).toHaveCount(0)
})

// ---------------------------------------------------------------------------------------------------------------
// Langkah editor (R5, usulan D437)
// ---------------------------------------------------------------------------------------------------------------

test("langkah: dibuka di langkah wajib pertama yang belum lengkap, bagian lain tersembunyi, isian bertahan saat pindah", async ({ page }) => {
  await page.goto(`/usaha/jasa/${ID}`, { waitUntil: "load" })
  const stepper = page.getByRole("navigation", { name: "Langkah jasa" })
  await expect(page.getByRole("heading", { level: 2, name: "Pekerja" })).toBeVisible()
  await expect(stepper.locator('[aria-current="step"]')).toContainText("Pekerja")
  await expect(stepper).toContainText("Langkah 4 dari 5: Pekerja")
  await expect(stepButton(page, 1)).toHaveAttribute("aria-label", "Langkah 1, Info jasa, selesai")
  await expect(page.getByRole("textbox", { name: "Judul" })).toBeHidden()
  await page.waitForTimeout(1500)

  await stepButton(page, 1).click()
  await expect(page.getByRole("heading", { level: 2, name: "Info jasa" })).toBeFocused()
  await page.getByRole("textbox", { name: "Judul" }).fill(TYPED)
  // Pindah lewat stepper saat ada perubahan tetap boleh, dengan penanda di langkah itu.
  await stepButton(page, 3).click()
  await expect(page.getByRole("heading", { level: 2, name: "Foto dan FAQ" })).toBeVisible()
  await expect(page.getByRole("textbox", { name: "Judul" })).toBeHidden()
  await expect(page.getByRole("alertdialog")).toHaveCount(0)
  await expect(stepButton(page, 1)).toHaveAttribute("aria-label", /belum disimpan/)
  await expect(stepButton(page, 4)).not.toHaveAttribute("aria-label", /belum disimpan/)

  await stepButton(page, 1).click()
  await expect(page.getByRole("textbox", { name: "Judul" })).toHaveValue(TYPED)
  await expect(stepper).toContainText("Langkah 1 dari 5: Info jasa · belum disimpan")
})

test("Simpan dan lanjut: muncul saat ada perubahan, gagal tetap di langkah itu dengan galat, berhasil pindah ke langkah berikutnya", async ({ page }) => {
  await openInfo(page)
  const nav = page.getByRole("navigation", { name: "Pindah langkah" })
  await expect(nav.getByRole("button", { name: "Berikutnya: Pilihan dan harga" })).toBeVisible()
  await expect(nav.getByRole("button", { name: "Simpan dan lanjut" })).toHaveCount(0)

  await page.getByRole("textbox", { name: "Judul" }).fill(TYPED)
  const saveNext = nav.getByRole("button", { name: "Simpan dan lanjut" })
  await expect(saveNext).toBeVisible()
  await expect(nav.getByRole("button", { name: /^Berikutnya/ })).toHaveCount(0)

  patchFails = true
  await saveNext.click()
  await expect(page.getByRole("form", { name: "Info jasa" }).getByRole("alert").first()).toBeVisible()
  await expect(page.getByRole("heading", { level: 2, name: "Info jasa" })).toBeVisible()
  await expect(page.getByRole("textbox", { name: "Judul" })).toHaveValue(TYPED)
  expect(patched).toHaveLength(1)

  patchFails = false
  await saveNext.click()
  await expect(page.getByRole("heading", { level: 2, name: "Pilihan dan harga" })).toBeFocused()
  expect(patched).toHaveLength(2)
  expect(patched[1]).toMatchObject({ title: TYPED })
  await expect(stepButton(page, 1)).not.toHaveAttribute("aria-label", /belum disimpan/)
  await expect(nav.getByRole("button", { name: "Berikutnya: Foto dan FAQ" })).toBeVisible()
})
