import { expect, test, type Page } from "@playwright/test"
import { mockApi, ok, open, PROV } from "./api-tiruan"

// Revisi R6 (usulan D441 sampai D445): area pekerja responsif dalam satu pohon komponen. Sesi dan API TIRUAN,
// tidak ada yang ditulis ke API dev. watchPosition tiruan menghitung pemasangan WorkerPresence: kalau versi HP dan
// desktop dirender berdampingan, hitungannya menjadi dua.

const ORDER = "40000000-0000-4000-8000-0000000000b1"

const ME_WORKER = {
  id: "u1",
  full_name: "Uji Pekerja",
  email: "uji@contoh.id",
  pending_email: null,
  phone: "+6281234567890",
  role: "CLIENT",
  avatar_url: null,
  email_verified: true,
  email_verified_at: "2026-11-01T00:00:00.000Z",
  created_at: "2026-11-01T00:00:00.000Z",
  provider: null,
  worker: { id: "w1", provider_profile_id: PROV, is_owner: false },
}

const MEMBERSHIP = {
  id: "w1",
  display_name: "Uji Pekerja",
  is_owner: false,
  membership_status: "ACTIVE",
  accepts_assignments: true,
  // Toggle menyala: WorkerPresence memasang watchPosition.
  is_available: true,
  listings: [{ id: "10000000-0000-4000-8000-000000000001", title: "Servis Listrik Rumah", status: "ACTIVE" }],
  user: { id: "u1", full_name: "Uji Pekerja" },
  experience_note: null,
  created_at: "2026-11-01T00:00:00.000Z",
  approved_at: "2026-11-02T00:00:00.000Z",
  provider_profile_id: PROV,
  current_latitude: -8.65,
  current_longitude: 115.21,
  location_updated_at: "2026-12-24T00:00:00.000Z",
  provider: { id: PROV, business_name: "Usaha Uji", provider_type: "BUSINESS" },
}

const paid = {
  id: ORDER,
  order_number: "JSN-20261224-0001",
  status: "PAID",
  booking_mode: "AVAILABLE_NOW",
  scheduled_at: null,
  depart_available_at: null,
  client_id: "c1",
  client_name: "Pelanggan Uji",
  provider: { id: PROV, business_name: "Usaha Uji", provider_type: "BUSINESS" },
  listing: { id: "10000000-0000-4000-8000-000000000001", title: "Servis Listrik Rumah" },
  assigned_worker: { id: "w1", name: "Uji Pekerja" },
  crew: [],
  service: { address: "Jl. Uji No. 1", latitude: -8.65, longitude: 115.21, notes: null, location_source: "GPS", location_accuracy_m: 10 },
  duration_minutes: 60,
  attributes: {},
  price: null,
  response_deadline_at: null,
  payment_deadline_at: null,
  payment: null,
  accepted_at: "2026-12-24T01:00:00.000Z",
  paid_at: "2026-12-24T01:05:00.000Z",
  started_at: null,
  completed_at: null,
  settlement_due_at: null,
  verification_expires_at: null,
  verification_locked_until: null,
  verification_attempts_left: null,
  dispute: null,
  refund: null,
  late_payment: null,
  has_review: false,
  review: null,
  review_deadline_at: null,
  cancelled_at: null,
  cancelled_by: null,
  cancellation_reason: null,
  created_at: "2026-12-24T00:55:00.000Z",
  updated_at: "2026-12-24T01:10:00.000Z",
}

async function setup(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __watchCalls: number }
    w.__watchCalls = 0
    const position = { coords: { latitude: -8.65, longitude: 115.21, accuracy: 20 }, timestamp: Date.now() } as GeolocationPosition
    navigator.geolocation.getCurrentPosition = (success) => success(position)
    navigator.geolocation.watchPosition = (success) => {
      w.__watchCalls++
      setTimeout(() => success(position), 50)
      return w.__watchCalls
    }
    navigator.geolocation.clearWatch = () => undefined
  })
  await mockApi(page, {
    me: ME_WORKER,
    handlers: {
      "GET /workers/me": (route) => ok(route, MEMBERSHIP),
      "GET /orders": (route, url) => {
        const rows = url.searchParams.get("status")?.includes("PAID") ? [paid] : []
        return ok(route, rows, { page: 1, limit: 50, total: rows.length })
      },
      [`GET /orders/${ORDER}`]: (route) => ok(route, paid),
    },
  })
}

const watchCalls = (page: Page) => page.evaluate(() => (window as unknown as { __watchCalls: number }).__watchCalls)
const sidebar = (page: Page) => page.getByRole("navigation", { name: "Menu area" })
const bottomNav = (page: Page) => page.getByRole("navigation", { name: "Navigasi utama" })

test("D441: 1280 px menampilkan sidebar 48 px tanpa navigasi bawah, WorkerPresence terpasang sekali", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await setup(page)
  await open(page, "/pekerja")
  await expect(sidebar(page)).toBeVisible()
  await expect(bottomNav(page)).toBeHidden()
  const beranda = sidebar(page).getByRole("link", { name: "Beranda" })
  await expect(beranda).toHaveAttribute("aria-current", "page")
  expect((await beranda.boundingBox())?.height).toBeGreaterThanOrEqual(48)
  await expect.poll(() => watchCalls(page)).toBe(1)
  // Pindah halaman di dalam area tidak memasang ulang layout.
  await sidebar(page).getByRole("link", { name: "Tugas" }).click()
  await expect(page.getByRole("heading", { level: 1, name: "Tugas" })).toBeVisible()
  expect(await watchCalls(page)).toBe(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
})

test("D441: 390 px tetap navigasi bawah tanpa sidebar, WorkerPresence terpasang sekali", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup(page)
  await open(page, "/pekerja")
  await expect(bottomNav(page)).toBeVisible()
  await expect(sidebar(page)).toBeHidden()
  await expect.poll(() => watchCalls(page)).toBe(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
})

test("D441: melebarkan jendela dari HP ke desktop hanya berganti CSS, watchPosition tidak dipasang ulang", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup(page)
  await open(page, "/pekerja")
  await expect.poll(() => watchCalls(page)).toBe(1)
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect(sidebar(page)).toBeVisible()
  await expect(bottomNav(page)).toBeHidden()
  await page.setViewportSize({ width: 768, height: 1024 })
  await expect(bottomNav(page)).toBeVisible()
  expect(await watchCalls(page)).toBe(1)
})

test("D444: detail tugas 1280 px dua kolom, aksi lapangan 48 px di aside di samping Rincian", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await setup(page)
  await open(page, `/pekerja/tugas/${ORDER}`)
  const depart = page.getByRole("button", { name: "Berangkat" }).filter({ visible: true })
  await expect(depart).toHaveCount(1)
  await expect(depart).toBeInViewport()
  const button = await depart.boundingBox()
  const details = await page.getByRole("heading", { name: "Rincian", exact: true }).boundingBox()
  expect(button!.height).toBeGreaterThanOrEqual(48)
  // Aside di kanan kolom Rincian, bukan di bawahnya.
  expect(button!.x).toBeGreaterThan(details!.x + 300)
})
