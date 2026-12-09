import { expect, test, type Page, type Route } from "@playwright/test"

// Editor jasa W4b dengan sesi dan API TIRUAN (page.route): tanpa login, tanpa menulis data. Memeriksa
// peringatan perubahan belum disimpan (usulan D362) dan isian yang dibuang setelah halaman ditinggal (D263).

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

async function mockEditor(page: Page) {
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
    if (path === `/providers/me/listings/${ID}`) return ok(LISTING)
    if (path === "/providers/me/listings") return ok([LISTING], { page: 1, limit: 20, total: 1 })
    if (path === "/subcategories/sub-1/attributes") return ok([])
    if (path === "/providers/me/workers") return ok([])
    return ok([], { page: 1, limit: 20, total: 0 })
  })
}

async function typeTitle(page: Page) {
  await page.goto(`/usaha/jasa/${ID}`, { waitUntil: "load" })
  const title = page.getByRole("textbox", { name: "Judul" })
  await title.waitFor()
  await page.waitForTimeout(1500)
  await title.fill(TYPED)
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

test("Ctrl+klik dan klik tengah tidak dicegat, tautan bagian di halaman yang sama juga tidak", async ({ page, context }) => {
  await typeTitle(page)
  const link = page.getByRole("link", { name: "Saldo" }).filter({ visible: true }).first()

  const opened = context.waitForEvent("page")
  await link.click({ modifiers: ["Control"] })
  await (await opened).close()
  await link.click({ button: "middle" })
  await page.getByRole("link", { name: /^Buka/ }).first().click()

  await page.waitForTimeout(500)
  await expect(page.getByRole("alertdialog")).toHaveCount(0)
  expect(new URL(page.url()).pathname).toBe(`/usaha/jasa/${ID}`)
})

test("tanpa perubahan tidak ada dialog", async ({ page }) => {
  await page.goto(`/usaha/jasa/${ID}`, { waitUntil: "load" })
  await page.getByRole("textbox", { name: "Judul" }).waitFor()
  await page.waitForTimeout(1500)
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
