import { expect, test, type Page } from "@playwright/test"
import { mockChat } from "./asisten-mocks"

// Revisi R2 beranda (usulan D408 sampai D413). Hero sepenuhnya di sisi client dan tidak menulis apa pun.
// Bagian jasa per kategori dirender server dari API dev (hanya baca), jadi tes itu dilewati kalau kosong.

const TITLE = "Jasa panggilan yang datang ke tempatmu, sekarang atau sesuai jadwal"
const LEAD = "Pilih jasanya, tentukan lokasimu, lalu pantau pekerja sampai tiba. Pembayaranmu ditahan sampai pekerjaan selesai."
const NOW_HINT = "Tampilkan jasa yang pekerjanya siap berangkat sekarang."
const SCHEDULED_HINT = "Pilih tanggal dan jam kedatangan, sampai 30 hari ke depan."
// token-check-ignore: regex UUID, bukan kelas Tailwind
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"

const main = (page: Page) => page.getByRole("main")
const searchForm = (page: Page) => main(page).getByRole("search")
const illustration = (page: Page) => main(page).getByRole("img", { name: /^Ilustrasi contoh pesanan/ })

/** Tunggu hidrasi: klik sebelum React terpasang tidak memicu onSubmit atau onClick. */
async function open(page: Page) {
  await page.goto("/")
  await expect(main(page).getByRole("heading", { level: 1 })).toBeVisible()
  await page.waitForLoadState("networkidle")
}

test.describe("hero", () => {
  test("judul, paragraf, dan metadata sesuai teks final", async ({ page }) => {
    await open(page)
    await expect(main(page).getByRole("heading", { level: 1 })).toHaveText(TITLE)
    await expect(main(page).getByText(LEAD)).toBeVisible()
    await expect(page).toHaveTitle("Jasana: jasa panggilan yang datang ke tempatmu")
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", LEAD)
    // Titik masuk Asisten lama sudah diganti kartu Asisten (usulan D411).
    await expect(main(page).getByText("Bingung pilih jasa?")).toHaveCount(0)
  })

  test("Sekarang mengirim booking_mode dan available_now", async ({ page }) => {
    await open(page)
    await expect(searchForm(page).getByText(NOW_HINT)).toBeVisible()
    await searchForm(page).getByLabel("Cari jasa").fill("  servis ac ")
    await searchForm(page).getByRole("button", { name: "Cari jasa" }).click()
    await page.waitForURL((url) => url.pathname === "/cari")
    const sp = new URL(page.url()).searchParams
    expect(Object.fromEntries(sp)).toEqual({ q: "servis ac", booking_mode: "AVAILABLE_NOW", available_now: "true" })
  })

  test("Terjadwal mengganti petunjuk dan hanya mengirim booking_mode", async ({ page }) => {
    await open(page)
    await searchForm(page).getByRole("tab", { name: "Terjadwal" }).click()
    await expect(searchForm(page).getByText(SCHEDULED_HINT)).toBeVisible()
    await expect(searchForm(page).getByText(NOW_HINT)).toBeHidden()
    await searchForm(page).getByLabel("Cari jasa").fill("rias")
    await searchForm(page).getByLabel("Cari jasa").press("Enter")
    await page.waitForURL((url) => url.pathname === "/cari")
    expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({ q: "rias", booking_mode: "SCHEDULED" })
  })

  test("izin lokasi ditolak: pesan jelas, pencarian tetap jalan tanpa lokasi", async ({ page }) => {
    await open(page)
    await searchForm(page).getByRole("button", { name: "Pakai lokasiku" }).click()
    await expect(searchForm(page).getByRole("status")).toHaveText(
      "Izin lokasi ditolak. Izinkan akses lokasi di pengaturan browser, atau cari tanpa lokasi.",
    )
    await searchForm(page).getByRole("button", { name: "Cari jasa" }).click()
    await page.waitForURL((url) => url.pathname === "/cari")
    expect(new URL(page.url()).searchParams.has("lat")).toBe(false)
  })

  test.describe("dengan izin lokasi", () => {
    test.use({ permissions: ["geolocation"], geolocation: { latitude: -8.670458123, longitude: 115.2126299 } })

    test("Pakai lokasiku menambahkan lat dan lng enam desimal, bisa dilepas lagi", async ({ page }) => {
      await open(page)
      const button = searchForm(page).getByRole("button", { name: "Pakai lokasiku" })
      await button.click()
      const located = searchForm(page).getByRole("button", { name: "Memakai lokasimu" })
      await expect(located).toHaveAttribute("aria-pressed", "true")
      await located.click()
      await expect(button).toHaveAttribute("aria-pressed", "false")
      await button.click()
      await expect(located).toBeVisible()
      await searchForm(page).getByRole("button", { name: "Cari jasa" }).click()
      await page.waitForURL((url) => url.pathname === "/cari")
      const sp = new URL(page.url()).searchParams
      expect([sp.get("lat"), sp.get("lng")]).toEqual(["-8.670458", "115.212630"])
    })
  })

  test("kartu Asisten: tiga contoh mengisi kotak tulis tanpa mengirim", async ({ page }) => {
    const mock = await mockChat(page)
    await open(page)
    const examples = main(page).getByRole("list", { name: "Contoh pertanyaan" }).getByRole("link")
    await expect(examples).toHaveText(["AC kamar menetes air", "Motor mogok, bisa datang sore ini?", "Fotografer wisuda hari Sabtu"])
    await expect(examples.first()).toHaveAttribute("href", "/asisten?isi=AC%20kamar%20menetes%20air")
    await expect(main(page).getByRole("link", { name: "Tanya Asisten Jasana" })).toHaveAttribute("href", "/asisten")

    await examples.nth(2).click()
    await page.waitForURL((url) => url.pathname === "/asisten")
    await expect(page.getByLabel("Pesan untuk Asisten").filter({ visible: true })).toHaveValue("Fotografer wisuda hari Sabtu")
    expect(mock.created).toBe(0)
    expect(mock.sent).toHaveLength(0)
  })
})

test.describe("HP 390 x 844", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("judul dan seluruh kartu pencarian terlihat tanpa menggulir", async ({ page }) => {
    await open(page)
    for (const target of [
      main(page).getByRole("heading", { level: 1 }),
      searchForm(page).getByRole("button", { name: "Cari jasa" }),
      searchForm(page).getByRole("tablist", { name: "Mode pemesanan" }),
      searchForm(page).getByText(NOW_HINT),
    ]) {
      const box = await target.boundingBox()
      expect(box, String(target)).not.toBeNull()
      expect(box!.y + box!.height).toBeLessThanOrEqual(844)
    }
  })
})

test.describe("ilustrasi", () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test("satu gambar berlabel, isinya tidak bisa difokus", async ({ page }) => {
    await open(page)
    await expect(illustration(page)).toBeVisible()
    expect(await illustration(page).evaluate((el) => (el as HTMLElement).inert)).toBe(true)
    await expect(illustration(page).locator("a, button, input, [tabindex]")).toHaveCount(0)
  })

  test("prefers-reduced-motion: diam di keadaan pekerja tiba", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await open(page)
    const opacity = (text: string) =>
      illustration(page)
        .getByText(text, { exact: true })
        .filter({ visible: true })
        .first()
        .evaluate((el) => {
          // Teks status ada di span yang dianimasikan; naik sampai ketemu kelas hero-ill-status*.
          let node: Element | null = el
          while (node && !/hero-ill-status/.test(node.className.toString())) node = node.parentElement
          return getComputedStyle(node ?? el).opacity
        })
    expect(await opacity("Pekerja tiba di lokasimu")).toBe("1")
    expect(await opacity("Pesanan diterima penyedia")).toBe("0")
    expect(await opacity("Pekerjaan selesai")).toBe("0")
    const animations = await illustration(page).evaluate((el) => el.getAnimations({ subtree: true }).length)
    expect(animations).toBe(0)
  })
})

test("jasa per kategori: paling banyak empat kartu dan Lihat semua ke pencarian terpopuler", async ({ page }) => {
  await open(page)
  const sections = main(page).locator('section[aria-labelledby^="kategori-"]')
  const count = await sections.count()
  test.skip(count === 0, "Data dev belum punya jasa tayang")
  expect(count).toBeLessThanOrEqual(6)
  for (let i = 0; i < count; i++) {
    const section = sections.nth(i)
    expect(await section.getByRole("listitem").count()).toBeLessThanOrEqual(4)
    await expect(section.getByRole("link", { name: /^Lihat semua jasa / })).toHaveAttribute(
      "href",
      new RegExp(`^/cari\\?category_id=${UUID}&sort=popular$`),
    )
  }
})
