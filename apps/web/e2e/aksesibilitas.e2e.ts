import { expect, test, type Locator, type Page } from "@playwright/test"
import { mockApi, ok, open, PROV } from "./api-tiruan"

// Perbaikan aksesibilitas A1, A2, dan A4 sampai A8 dari audit (design-v3/ARAH-DESAIN.md 1.2). Sesi dan API TIRUAN.
// Area sentuh diukur lewat elementFromPoint, karena sebagian diperluas ::before yang tidak terlihat boundingBox.

const LISTING = { id: "10000000-0000-4000-8000-000000000001", title: "Servis Listrik Rumah" }
const ORDER = "40000000-0000-4000-8000-0000000000c1"
const ME = {
  id: "u1", full_name: "Uji Akses", email: "uji@contoh.id", pending_email: null, phone: "+6281234567890", role: "CLIENT", avatar_url: null,
  email_verified: true, email_verified_at: "2026-11-01T00:00:00.000Z", created_at: "2026-11-01T00:00:00.000Z", provider: null,
  worker: { id: "w1", provider_profile_id: PROV, is_owner: false },
}
const MEMBERSHIP = {
  id: "w1", display_name: "Uji Akses", is_owner: false, membership_status: "ACTIVE", accepts_assignments: true, is_available: false,
  listings: [{ ...LISTING, status: "ACTIVE" }], user: { id: "u1", full_name: "Uji Akses" }, experience_note: null,
  created_at: "2026-11-01T00:00:00.000Z", approved_at: "2026-11-02T00:00:00.000Z", provider_profile_id: PROV,
  current_latitude: null, current_longitude: null, location_updated_at: null,
  provider: { id: PROV, business_name: "Usaha Uji", provider_type: "BUSINESS" },
}
const order = () => ({
  id: ORDER, order_number: "JSN-20261224-0001", status: "PENDING_ACCEPTANCE", booking_mode: "AVAILABLE_NOW", scheduled_at: null,
  depart_available_at: null, client_id: "c1", client_name: "Pelanggan Uji", provider: { id: PROV, business_name: "Usaha Uji", provider_type: "BUSINESS" },
  listing: LISTING, assigned_worker: null, crew: [],
  service: { address: "Jl. Uji No. 1", latitude: -8.65, longitude: 115.21, notes: null, location_source: "GPS", location_accuracy_m: 10 },
  duration_minutes: 60, attributes: {}, price: null, response_deadline_at: new Date(Date.now() + 240_000).toISOString(), payment_deadline_at: null,
  payment: null, accepted_at: null, paid_at: null, started_at: null, completed_at: null, settlement_due_at: null, verification_expires_at: null,
  verification_locked_until: null, verification_attempts_left: null, dispute: null, refund: null, late_payment: null, has_review: false, review: null,
  review_deadline_at: null, cancelled_at: null, cancelled_by: null, cancellation_reason: null,
  created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
})

async function pekerja(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApi(page, {
    me: ME,
    handlers: {
      "GET /workers/me": (route) => ok(route, MEMBERSHIP),
      "GET /orders": (route, url) => {
        const rows = url.searchParams.get("status")?.includes("PENDING_ACCEPTANCE") ? [order()] : []
        return ok(route, rows, { page: 1, limit: 50, total: rows.length })
      },
      [`GET /orders/${ORDER}`]: (route) => ok(route, order()),
    },
  })
}

/** Tinggi area yang benar-benar bisa diketuk di garis tengah elemen (px bulat). */
async function touchHeight(target: Locator): Promise<number> {
  await target.scrollIntoViewIfNeeded()
  await target.evaluate((el) => el.scrollIntoView({ block: "center" }))
  return target.evaluate((el) => {
    const box = el.getBoundingClientRect()
    const x = box.left + box.width / 2
    const middle = box.top + box.height / 2
    const hit = (y: number) => {
      const top = document.elementFromPoint(x, y)
      return !!top && el.contains(top)
    }
    let up = 0
    let down = 0
    while (up < 40 && hit(middle - up - 0.5)) up += 0.5
    while (down < 40 && hit(middle + down + 0.5)) down += 0.5
    return Math.round(up + down)
  })
}

test("A1: fokus keyboard di panel tab terlihat", async ({ page }) => {
  await pekerja(page)
  await open(page, "/pekerja/tugas")
  await page.getByRole("tab", { selected: true }).focus()
  await page.keyboard.press("Tab")
  const panel = page.getByRole("tabpanel")
  await expect(panel).toBeFocused()
  expect(await panel.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(/0px 0px 0px 4px/)
})

test("A2: /cari tidak bergeser ke samping di 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await open(page, "/cari")
  await expect(page.getByRole("main").getByRole("heading", { level: 3 }).first()).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test("A4 dan A7: area pekerja, target sentuh minimal 48 px", async ({ page }) => {
  await pekerja(page)
  await open(page, "/pekerja")
  await expect(page.getByRole("link", { name: "Lihat detail pesanan" })).toBeVisible()
  for (const target of [
    page.getByRole("switch"),
    page.getByRole("banner").getByRole("link", { name: "Notifikasi" }),
    page.getByRole("link", { name: "Lihat detail pesanan" }),
    page.getByRole("link", { name: "Lihat semua tugas" }),
  ])
    expect(await touchHeight(target), String(target)).toBeGreaterThanOrEqual(48)
})

test("A5 dan A6: tab, logo, Lihat semua, dan tautan footer minimal 44 px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, "/")
  const targets = [
    page.getByRole("tab", { name: "Terjadwal" }),
    page.getByRole("banner").getByRole("link", { name: "Jasana" }),
    ...(await page.getByRole("contentinfo").getByRole("link").all()),
  ]
  const more = page.getByRole("link", { name: /^Lihat semua jasa / })
  if ((await more.count()) > 0) targets.push(more.first())
  for (const target of targets) expect(await touchHeight(target), String(target)).toBeGreaterThanOrEqual(44)
})

test("A6: Lihat halaman jasa di detail pesanan bisa diketuk 48 px", async ({ page }) => {
  await pekerja(page)
  await open(page, `/pekerja/tugas/${ORDER}`)
  expect(await touchHeight(page.getByRole("link", { name: "Lihat halaman jasa" }))).toBeGreaterThanOrEqual(48)
})

test("A8: judul daftar hasil menyambung h1 ke h3 di HP", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, "/cari")
  await expect(page.getByRole("region", { name: "Hasil pencarian" }).getByRole("heading", { level: 2, name: "Hasil pencarian" })).toBeAttached()
  await expect(page.getByRole("main").getByRole("heading", { level: 3 }).first()).toBeVisible()
  const levels = await page
    .getByRole("main")
    .getByRole("heading")
    .evaluateAll((all) => all.map((h) => Number(h.tagName[1])))
  for (let i = 1; i < levels.length; i++) expect(levels[i]! - levels[i - 1]!).toBeLessThanOrEqual(1)
})
