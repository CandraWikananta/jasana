import { expect, test, type Page } from "@playwright/test"
import { fail, ME_ADMIN, ME_OWNER, mockApi, ok, open, PROV } from "./api-tiruan"

// Fase R1: komponen dasar (usulan D401 sampai D407) dengan sesi dan API TIRUAN. Tidak ada yang ditulis ke API dev.

const WD = (n: number) => `70000000-0000-4000-8000-00000000000${n}`
const ORDER = "40000000-0000-4000-8000-0000000000a1"

// ---------------------------------------------------------------------------------------------------------------
// D403: rincian pencairan di Dialog, fokus kembali ke pemicu atau ke region tabel
// ---------------------------------------------------------------------------------------------------------------

const withdrawal = (id: string, name: string, status = "REQUESTED") => ({
  id,
  amount: 250_000,
  admin_fee: 5_000,
  net_amount: 245_000,
  bank_code: "ID_BCA",
  bank_account_number: "1234567890",
  bank_account_name: name,
  status,
  failure_code: null,
  rejection_reason: null,
  reviewed_at: null,
  completed_at: null,
  reversed_at: null,
  created_at: "2026-12-10T02:00:00.000Z",
  xendit_payout_id: null,
  xendit_payout_status: null,
  provider: { id: PROV, business_name: name },
})

async function mockWithdrawals(page: Page) {
  const rows = [withdrawal(WD(1), "Usaha Satu"), withdrawal(WD(2), "Usaha Dua")]
  await mockApi(page, {
    me: ME_ADMIN,
    handlers: {
      "GET /admin/withdrawals": (route, url) => {
        const status = url.searchParams.get("status")
        const data = rows.filter((r) => !status || r.status === status)
        return ok(route, data, { page: 1, limit: 20, total: data.length })
      },
      [`POST /admin/withdrawals/${WD(1)}/approve`]: (route) => {
        rows[0].status = "DISBURSING"
        return ok(route, rows[0])
      },
    },
  })
}

test("D403: Periksa membuka dialog berkaki tetap; Esc mengembalikan fokus ke tombol Periksa", async ({ page }) => {
  await mockWithdrawals(page)
  await open(page, "/admin/pencairan")
  const trigger = page.getByRole("button", { name: /^Periksa pencairan Usaha Dua/ })
  await trigger.click()
  const dialog = page.getByRole("dialog", { name: "Usaha Dua" })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole("button", { name: "Setujui" })).toBeInViewport()
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
})

test("D403: setelah disetujui barisnya keluar dari tab, fokus pindah ke region tabel", async ({ page }) => {
  await mockWithdrawals(page)
  await open(page, "/admin/pencairan")
  await page.getByRole("button", { name: /^Periksa pencairan Usaha Satu/ }).click()
  const dialog = page.getByRole("dialog", { name: "Usaha Satu" })
  await dialog.getByRole("button", { name: "Setujui" }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Setujui dan kirim" }).click()
  await expect(page.getByText("Pencairan disetujui dan sedang dikirim")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  const region = page.getByRole("region", { name: "Antrean pencairan" })
  await expect(region.getByRole("row")).toHaveCount(2)
  await expect(region).toBeFocused()
})

// ---------------------------------------------------------------------------------------------------------------
// D407: galat lokasi check-in sebagai toast 8 detik, bukan banner
// ---------------------------------------------------------------------------------------------------------------

const onTheWay = {
  id: ORDER,
  order_number: "JSN-20261213-0001",
  status: "ON_THE_WAY",
  booking_mode: "AVAILABLE_NOW",
  scheduled_at: null,
  depart_available_at: null,
  client_id: "c1",
  client_name: "Pelanggan Uji",
  provider: { id: PROV, business_name: "Usaha Uji", provider_type: "BUSINESS" },
  listing: { id: "10000000-0000-4000-8000-000000000001", title: "Servis Listrik Rumah" },
  assigned_worker: { id: "w-own", name: "Uji Pemilik" },
  crew: [],
  service: { address: "Jl. Uji No. 1", latitude: -8.65, longitude: 115.21, notes: null, location_source: "GPS", location_accuracy_m: 10 },
  duration_minutes: 60,
  attributes: {},
  price: null,
  response_deadline_at: null,
  payment_deadline_at: null,
  payment: null,
  accepted_at: "2026-12-13T01:00:00.000Z",
  paid_at: "2026-12-13T01:05:00.000Z",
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
  created_at: "2026-12-13T00:55:00.000Z",
  updated_at: "2026-12-13T01:10:00.000Z",
}

test("D407: di luar radius tampil toast berisi jarak dan batas, tanpa banner; tekan ulang tetap satu toast", async ({ page }) => {
  // Emulasi GPS msedge tidak selalu menjawab; titik tetap lewat stub supaya yang diuji hanya tampilan galatnya.
  await page.addInitScript(() => {
    const position = { coords: { latitude: -8.66, longitude: 115.21, accuracy: 20 }, timestamp: Date.now() } as GeolocationPosition
    navigator.geolocation.getCurrentPosition = (success) => success(position)
    navigator.geolocation.watchPosition = () => 0
  })
  const calls = await mockApi(page, {
    me: ME_OWNER,
    handlers: {
      [`GET /orders/${ORDER}`]: (route) => ok(route, onTheWay),
      [`POST /orders/${ORDER}/check-in`]: (route) =>
        fail(route, 422, "CHECKIN_OUT_OF_RADIUS", [
          { path: "distance_meters", message: "1112 m", value: 1112 },
          { path: "radius_meters", message: "100 m", value: 100 },
        ]),
    },
  })
  await open(page, `/pekerja/tugas/${ORDER}`)
  const button = page.getByRole("button", { name: "Saya sudah sampai" }).filter({ visible: true }).first()
  await button.click()
  const toast = page.locator("[data-sonner-toast]")
  await expect(toast).toHaveCount(1)
  await expect(toast).toContainText("Jarakmu sekitar 1112 m dari titik layanan, batasnya 100 m.")
  await expect(page.getByRole("alert").filter({ hasText: "di luar radius" })).toHaveCount(0)

  await button.click()
  await expect.poll(() => calls.bodies[`POST /orders/${ORDER}/check-in`]?.length).toBe(2)
  await expect(toast).toHaveCount(1)
})

// ---------------------------------------------------------------------------------------------------------------
// D406: muncul saat digulir di /cari, sekali per elemen, mati saat reduced motion
// ---------------------------------------------------------------------------------------------------------------

const card = (i: number) => ({
  id: `10000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`,
  title: `Jasa Uji ${i}`,
  price: 100_000 + i * 1_000,
  price_unit: "PER_VISIT",
  estimated_duration_minutes: 60,
  supports_scheduled: true,
  supports_available_now: false,
  rating_average: 4.5,
  rating_count: 3,
  order_count: 5,
  subcategory: { id: "s1", name: "Listrik" },
  provider: { id: PROV, display_name: "Usaha Uji", business_name: "Usaha Uji", rating_average: 4.5, rating_count: 3 },
  primary_photo_url: null,
  distance_km: null,
})

async function mockSearch(page: Page) {
  await mockApi(page, {
    handlers: {
      "GET /listings": (route) => ok(route, Array.from({ length: 12 }, (_, i) => card(i + 1)), { page: 1, limit: 12, total: 12 }),
    },
  })
}

test("D406: kartu di bawah lipatan tersembunyi lalu muncul setelah digulir", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockSearch(page)
  await open(page, "/cari")
  const last = page.locator("[data-reveal]").last()
  await expect(last).toHaveAttribute("data-reveal", "hidden")
  await last.scrollIntoViewIfNeeded()
  await expect(last).toHaveAttribute("data-reveal", "shown")
  // Kartu pertama sudah terlihat saat dimuat: tidak pernah disembunyikan.
  await expect(page.getByRole("link", { name: /Jasa Uji 1\b/ })).toBeVisible()
})

test("D406: prefers-reduced-motion tidak menyembunyikan apa pun", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 390, height: 844 })
  await mockSearch(page)
  await open(page, "/cari")
  await expect(page.getByRole("link", { name: /Jasa Uji 12\b/ })).toBeAttached()
  await expect(page.locator('[data-reveal="hidden"]')).toHaveCount(0)
})

// ---------------------------------------------------------------------------------------------------------------
// D401: tab Pesanan saya tetap bisa dipindah dengan panah
// ---------------------------------------------------------------------------------------------------------------

test("D401: tab terpilih aria-selected dan berpindah dengan panah kanan", async ({ page }) => {
  await mockApi(page)
  await open(page, "/pesanan")
  const tabs = page.getByRole("tab")
  const first = tabs.first()
  await expect(first).toHaveAttribute("aria-selected", "true")
  await first.focus()
  await page.keyboard.press("ArrowRight")
  await expect(tabs.nth(1)).toBeFocused()
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true")
})
