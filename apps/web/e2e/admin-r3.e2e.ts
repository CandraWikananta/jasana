import { expect, test, type Page } from "@playwright/test"
import { fail, ME_ADMIN, mockApi, ok, open, type Handler } from "./api-tiruan"

// R3: revisi desain area admin (usulan D415 sampai D421) dengan sesi dan API TIRUAN (page.route). Tidak ada
// yang dibaca atau ditulis ke API dev.

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
})

const admin = (page: Page, handlers: Record<string, Handler> = {}) => mockApi(page, { me: ME_ADMIN, handlers })

// ---------------------------------------------------------------------------------------------------------------
// Laporan dan ringkasan (D415 sampai D417)
// ---------------------------------------------------------------------------------------------------------------

const PERIOD = { from: "2026-12-01", to: "2026-12-03", timezone: "WITA", days: 3 }
const RANGE = "dari=2026-12-01&sampai=2026-12-03"

const txRow = (tanggal: string, masuk: number, selesai: number) => ({
  tanggal,
  order_masuk: masuk,
  order_masuk_available_now: 0,
  order_masuk_scheduled: masuk,
  order_dibayar: selesai,
  nilai_dibayar: selesai * 100_000,
  order_selesai: selesai,
  order_batal: 0,
  order_direfund: 0,
})
const TX_ROWS = [txRow("2026-12-01", 1, 0), txRow("2026-12-02", 5, 2), txRow("2026-12-03", 2, 1)]
const TX_TOTALS = { order_masuk: 8, order_masuk_available_now: 0, order_masuk_scheduled: 8, order_dibayar: 3, nilai_dibayar: 300_000, order_selesai: 3, order_batal: 1, order_direfund: 0 }
const zero = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "number" ? 0 : v])) as T

const revRow = (tanggal: string, bersih: number) => ({
  tanggal,
  jumlah_order: bersih ? 1 : 0,
  nilai_harga_dasar: bersih * 10,
  nilai_opsi_tambahan: 0,
  nilai_transaksi: bersih * 10,
  fee_dipungut: bersih,
  fee_dikembalikan: 0,
  pendapatan_bersih: bersih,
  dana_dilepas_ke_penyedia: bersih * 9,
  dikembalikan_ke_client: 0,
})
const REV_ROWS = [revRow("2026-12-01", 0), revRow("2026-12-02", 100_000), revRow("2026-12-03", 0)]
const REV_TOTALS = {
  jumlah_order: 1,
  nilai_harga_dasar: 1_000_000,
  nilai_opsi_tambahan: 0,
  nilai_transaksi: 1_000_000,
  fee_dipungut: 100_000,
  fee_dikembalikan: 0,
  pendapatan_bersih: 100_000,
  dana_dilepas_ke_penyedia: 850_000,
  dikembalikan_ke_client: 50_000,
}

const reports = (over: { tx?: unknown; rev?: unknown } = {}): Record<string, Handler> => ({
  "GET /admin/reports/transactions": (route) => ok(route, over.tx ?? { period: PERIOD, rows: TX_ROWS, totals: TX_TOTALS }),
  "GET /admin/reports/revenue": (route) => ok(route, over.rev ?? { period: PERIOD, rows: REV_ROWS, totals: REV_TOTALS }),
})

test("laporan transaksi: grafik berjudul, ringkasan teks, dan tabel tetap ada", async ({ page }) => {
  await admin(page, reports())
  await open(page, `/admin/laporan?laporan=transaksi&${RANGE}`)
  const trend = page.getByRole("figure", { name: "Pesanan masuk dan selesai per hari" })
  await expect(trend).toBeVisible()
  await expect(trend).toContainText("Tertinggi 5 pesanan masuk pada 2 Des. Total periode 8 pesanan masuk dan 3 pesanan selesai.")
  await expect(page.getByRole("figure", { name: "Hasil pesanan periode ini" })).toContainText("Dibayar 3, Selesai 3, Batal 1, Dana dikembalikan 0.")
  await expect(page.getByRole("region", { name: "Laporan transaksi" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Terapkan" })).toBeVisible()
})

test("laporan transaksi: periode tanpa kejadian memakai keadaan kosong, tabel tetap tampil", async ({ page }) => {
  await admin(page, reports({ tx: { period: PERIOD, rows: TX_ROWS.map(zero), totals: zero(TX_TOTALS) } }))
  await open(page, `/admin/laporan?laporan=transaksi&${RANGE}`)
  await expect(page.getByText("Belum ada pesanan di periode ini.")).toHaveCount(2)
  await expect(page.locator(".recharts-surface")).toHaveCount(0)
  await expect(page.getByRole("region", { name: "Laporan transaksi" })).toBeVisible()
})

test("laporan pendapatan: aliran nilai transaksi dalam Rupiah dan persen", async ({ page }) => {
  await admin(page, reports())
  await open(page, `/admin/laporan?laporan=pendapatan&${RANGE}`)
  const flow = page.getByRole("figure", { name: "Ke mana nilai transaksi mengalir" })
  await expect(flow).toContainText(
    "Nilai transaksi Rp1.000.000: Pendapatan bersih Rp100.000 (10%), Dana cair ke penyedia Rp850.000 (85%), Dikembalikan ke pelanggan Rp50.000 (5%).",
  )
  await expect(flow).not.toContainText("Selisih pencatatan")
  await expect(page.getByRole("figure", { name: "Pendapatan bersih per hari" })).toContainText("Tertinggi Rp100.000 pada 2 Des.")
})

const providerRow = (n: number) => ({
  provider_profile_id: `60000000-0000-4000-8000-00000000000${n}`,
  business_name: `Usaha ${n}`,
  provider_type: "BUSINESS",
  order_masuk: 10 - n,
  order_diterima: 0,
  order_ditolak: 0,
  order_selesai: 0,
  sla_miss: 0,
  persen_sla_miss: null,
  order_disengketakan: 0,
  nilai_transaksi_settled: 0,
  dana_dilepas: 0,
  rating_average_saat_ini: 0,
  rating_count_saat_ini: 0,
})

test("laporan penyedia: grafik teratas hanya di halaman 1", async ({ page }) => {
  const totals = { order_masuk: 17, order_diterima: 0, order_ditolak: 0, order_selesai: 0, sla_miss: 0, persen_sla_miss: null, order_disengketakan: 0, nilai_transaksi_settled: 0, dana_dilepas: 0 }
  await admin(page, {
    "GET /admin/reports/providers": (route) => ok(route, { period: PERIOD, rows: [providerRow(1), providerRow(2)], totals }, { page: 1, limit: 20, total: 25 }),
  })
  await open(page, `/admin/laporan?laporan=penyedia&${RANGE}`)
  await expect(page.getByRole("figure", { name: "2 penyedia dengan pesanan masuk terbanyak" })).toContainText("Usaha 1 9, Usaha 2 8.")
  await open(page, `/admin/laporan?laporan=penyedia&${RANGE}&halaman=2`)
  await expect(page.getByRole("region", { name: "Laporan penyedia" })).toBeVisible()
  await expect(page.getByRole("figure")).toHaveCount(0)
})

test("ringkasan /admin: sparkline per angka dengan ringkasan untuk pembaca layar", async ({ page }) => {
  await admin(page, reports())
  await open(page, "/admin")
  await expect(page.getByText("Per hari bulan ini, tertinggi 5 pada 2 Des.")).toBeAttached()
  await expect(page.getByText("Per hari bulan ini, tertinggi Rp100.000 pada 2 Des.")).toBeAttached()
  // Keempat angka punya hari tertinggi di data tiruan, jadi keempatnya bergaris.
  await expect(page.locator(".recharts-surface")).toHaveCount(4)
})

// ---------------------------------------------------------------------------------------------------------------
// Katalog bertingkat (D418, D419)
// ---------------------------------------------------------------------------------------------------------------

const K1 = "70000000-0000-4000-8000-000000000001"
const K2 = "70000000-0000-4000-8000-000000000002"
const S1 = "71000000-0000-4000-8000-000000000001"
const A1 = "72000000-0000-4000-8000-000000000001"

const CATALOG = [
  {
    id: K1,
    name: "Perbaikan Rumah",
    slug: "perbaikan-rumah",
    description: null,
    icon_name: null,
    icon_url: null,
    display_order: 1,
    is_active: true,
    subcategories: [
      {
        id: S1,
        category_id: K1,
        name: "Servis AC",
        slug: "servis-ac",
        description: null,
        suggested_price_min: 100_000,
        suggested_price_max: 250_000,
        estimated_duration_minutes: 90,
        display_order: 1,
        is_active: true,
        attributes: [
          {
            id: A1,
            subcategory_id: S1,
            attribute_key: "jenis_paket",
            label: "Jenis paket",
            data_type: "SELECT",
            attribute_role: "OPTION",
            pricing_mode: "FLAT_PER_OPTION",
            options: [
              { value: "Cuci AC", is_active: true, duration_minutes: 60 },
              { value: "Isi freon", is_active: false, duration_minutes: 90 },
            ],
            validation_rule: null,
            unit: null,
            is_required: true,
            is_active: true,
            is_filterable: true,
            display_order: 1,
          },
        ],
      },
    ],
  },
  { id: K2, name: "Kategori Kosong", slug: "kategori-kosong", description: null, icon_name: null, icon_url: null, display_order: 2, is_active: false, subcategories: [] },
]

test("katalog: tingkat dibuka dengan keyboard, pilihan sebagai chip, menu, dan dialog ubah dengan galat 422", async ({ page }) => {
  const calls = await admin(page, {
    "GET /admin/catalog": (route) => ok(route, CATALOG),
    [`PATCH /admin/subcategories/${S1}`]: (route) => fail(route, 422, "VALIDATION_ERROR", [{ path: "slug", message: "Slug sudah dipakai" }]),
  })
  await open(page, "/admin/katalog")
  const category = page.getByRole("button", { name: "Perbaikan Rumah, kategori" })
  await expect(category).toHaveAttribute("aria-expanded", "false")
  await expect(page.getByRole("button", { name: "Servis AC, sub-kategori" })).toHaveCount(0)
  await category.focus()
  await page.keyboard.press("Enter")
  await expect(category).toHaveAttribute("aria-expanded", "true")

  const sub = page.getByRole("button", { name: "Servis AC, sub-kategori" })
  await sub.focus()
  await page.keyboard.press("Space")
  await expect(sub).toHaveAttribute("aria-expanded", "true")
  const chips = page.getByRole("list", { name: "Pilihan Jenis paket" })
  await expect(chips.getByRole("listitem")).toHaveText(["Cuci AC · 1 jam", "Isi freon · 1 jam 30 menit (nonaktif)"])

  // Kategori kosong yang dibuka menawarkan Tambah sub-kategori.
  await page.getByRole("button", { name: "Kategori Kosong, kategori" }).click()
  await expect(page.getByRole("button", { name: "Tambah sub-kategori di Kategori Kosong" })).toBeVisible()

  const trigger = page.getByRole("button", { name: "Aksi sub-kategori Servis AC" })
  await trigger.click()
  await expect(page.getByRole("menuitem")).toHaveText(["Ubah", "Nonaktifkan", "Tambah isian"])
  await page.getByRole("menuitem", { name: "Ubah" }).click()
  const dialog = page.getByRole("dialog", { name: "Ubah Servis AC" })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel("Nama")).toBeFocused()
  await dialog.getByRole("button", { name: "Simpan" }).click()
  await expect(dialog.getByText("Slug ini sudah dipakai. Pakai slug lain.")).toBeVisible()
  await expect(dialog.getByLabel("Slug")).toHaveAttribute("aria-invalid", "true")
  expect(calls.bodies[`PATCH /admin/subcategories/${S1}`]).toHaveLength(1)

  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
})

test("katalog: isian punya dua aksi langsung; nonaktifkan isian lewat dialog konfirmasi", async ({ page }) => {
  await admin(page, { "GET /admin/catalog": (route) => ok(route, CATALOG) })
  await open(page, `/admin/katalog?sub=${S1}`)
  await expect(page.getByRole("button", { name: "Ubah isian Jenis paket" })).toBeVisible()
  await page.getByRole("button", { name: "Nonaktifkan isian Jenis paket" }).click()
  await expect(page.getByRole("alertdialog", { name: "Nonaktifkan Jenis paket?" })).toBeVisible()
  await page.getByRole("button", { name: "Kembali" }).click()
  await page.getByRole("button", { name: "Ubah isian Jenis paket" }).click()
  await expect(page.getByRole("dialog", { name: "Ubah Jenis paket" })).toBeVisible()
})

test("katalog: rute sub-kategori lama dialihkan ke ?sub= dan barisnya terbuka serta terfokus", async ({ page }) => {
  await admin(page, { "GET /admin/catalog": (route) => ok(route, CATALOG) })
  await open(page, `/admin/katalog/${S1}`)
  await expect(page).toHaveURL(new RegExp(`/admin/katalog\\?sub=${S1}$`))
  const sub = page.getByRole("button", { name: "Servis AC, sub-kategori" })
  await expect(sub).toHaveAttribute("aria-expanded", "true")
  await expect(sub).toBeFocused()
  await expect(page.getByText("jenis_paket")).toBeVisible()
})

test("katalog: ?sub= yang tidak ada memunculkan pemberitahuan, katalog tetap tampil", async ({ page }) => {
  await admin(page, { "GET /admin/catalog": (route) => ok(route, CATALOG) })
  await open(page, "/admin/katalog?sub=79999999-0000-4000-8000-000000000009")
  await expect(page.getByText("Sub-kategori tidak ditemukan")).toBeVisible()
  await expect(page.getByRole("button", { name: "Perbaikan Rumah, kategori" })).toBeVisible()
})

// ---------------------------------------------------------------------------------------------------------------
// Pengaturan (D420, penyesuaian H262)
// ---------------------------------------------------------------------------------------------------------------

const setting = (key: string, value: number, min: number, max: number) => ({
  key,
  value,
  default_value: value,
  min,
  max,
  description: "",
  source: "DEFAULT",
  updated_by: null,
  updated_at: null,
})
const SETTINGS = [
  setting("withdrawal_min_amount", 50_000, 10_000, 10_000_000),
  setting("withdrawal_admin_fee", 6_500, 0, 100_000),
  setting("order_message_rate_per_minute", 20, 1, 120),
]

test("pengaturan: keterangan di Popover lewat klik dan keyboard, Esc mengembalikan fokus", async ({ page }) => {
  await admin(page, { "GET /admin/settings": (route) => ok(route, SETTINGS) })
  await open(page, "/admin/pengaturan")
  const row = page.getByRole("listitem").filter({ hasText: "Pesan per menit" })
  await expect(row).toContainText("20 pesan")

  const help = page.getByRole("button", { name: "Keterangan Pesan per menit" })
  await help.click()
  const info = page.getByRole("dialog", { name: "Keterangan Pesan per menit" })
  await expect(info).toContainText("1 pesan sampai 120 pesan")
  await expect(info).toContainText("Masih nilai bawaan")
  await page.keyboard.press("Escape")
  await expect(info).toHaveCount(0)
  await expect(help).toBeFocused()

  await page.keyboard.press("Enter")
  await expect(info).toBeVisible()
  await page.keyboard.press("Escape")
})

test("pengaturan: rentang diperiksa di browser, lalu konfirmasi dan tepat satu PATCH satu kunci", async ({ page }) => {
  const calls = await admin(page, {
    "GET /admin/settings": (route) => ok(route, SETTINGS),
    "PATCH /admin/settings": (route) => ok(route, SETTINGS.map((s) => (s.key === "order_message_rate_per_minute" ? { ...s, value: 21, source: "DATABASE" } : s))),
  })
  await open(page, "/admin/pengaturan")
  await page.getByRole("button", { name: "Ubah Pesan per menit" }).click()
  const dialog = page.getByRole("dialog", { name: "Ubah Pesan per menit" })
  const input = dialog.getByLabel("Nilai baru")
  await input.fill("999")
  await dialog.getByRole("button", { name: "Simpan" }).click()
  await expect(dialog.getByText("Paling besar 120 pesan")).toBeVisible()
  await expect(input).toBeFocused()
  expect(calls.bodies["PATCH /admin/settings"]).toBeUndefined()

  await input.fill("21")
  await dialog.getByRole("button", { name: "Simpan" }).click()
  const confirm = page.getByRole("dialog", { name: "Simpan perubahan ini?" })
  await expect(confirm).toContainText("Perubahan langsung berlaku untuk seluruh pengguna.")
  await expect(confirm).toContainText("20 pesan")
  await expect(confirm).toContainText("21 pesan")
  await confirm.getByRole("button", { name: "Simpan perubahan" }).click()
  await expect(page.getByText("Pengaturan disimpan")).toBeVisible()
  await expect(confirm).toHaveCount(0)
  expect(calls.bodies["PATCH /admin/settings"]).toEqual([{ order_message_rate_per_minute: 21 }])
  await expect(page.getByRole("listitem").filter({ hasText: "Pesan per menit" })).toContainText("21 pesan")
})

test("pengaturan: relasi biaya admin menyarankan urutan; 422 server ke isian, galat lain di dialog", async ({ page }) => {
  let reply: "422" | "500" = "422"
  await admin(page, {
    "GET /admin/settings": (route) => ok(route, SETTINGS),
    "PATCH /admin/settings": (route) =>
      reply === "422" ? fail(route, 422, "VALIDATION_ERROR", [{ path: "withdrawal_admin_fee", message: "teknis" }]) : fail(route, 500, "INTERNAL_ERROR"),
  })
  await open(page, "/admin/pengaturan")
  await page.getByRole("button", { name: "Ubah Biaya admin pencairan" }).click()
  const dialog = page.getByRole("dialog", { name: "Ubah Biaya admin pencairan" })
  const input = dialog.getByLabel("Nilai baru")

  await input.fill("60000")
  await dialog.getByRole("button", { name: "Simpan" }).click()
  await expect(dialog.getByText("Biaya admin harus di bawah minimum pencairan (Rp50.000). Naikkan minimum pencairan dulu, lalu biaya admin.")).toBeVisible()

  await input.fill("7000")
  await dialog.getByRole("button", { name: "Simpan" }).click()
  await page.getByRole("button", { name: "Simpan perubahan" }).click()
  await expect(dialog.getByText("Biaya admin harus di bawah minimum pencairan. Naikkan minimum pencairan dulu, lalu biaya admin.")).toBeVisible()
  await expect(input).toBeFocused()
  await expect(input).toHaveAttribute("aria-invalid", "true")

  reply = "500"
  await input.fill("7500")
  await dialog.getByRole("button", { name: "Simpan" }).click()
  await page.getByRole("button", { name: "Simpan perubahan" }).click()
  await expect(dialog.getByRole("alert")).toContainText("Terjadi kesalahan di server")
  await expect(input).toHaveValue("7500")
})
