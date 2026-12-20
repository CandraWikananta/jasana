import { expect, test, type Page } from "@playwright/test"
import { fail, ME_CLIENT, mockApi, ok, open, type Handler } from "./api-tiruan"

// Fase R4: akun, alamat, header tamu, toast, dan profil penyedia. Sesi dan API tiruan; hanya profil penyedia yang
// membaca API dev (tanpa menulis).

const API = "http://localhost:3000/api/v1"
const LISTING = "70000000-0000-4000-8000-000000000001"

const address = (id: string, label: string, over: Record<string, unknown> = {}) => ({
  id, label, address_line: `Jl. ${label} No. 1`, district: null, city: "Denpasar", province: "Bali", postal_code: null,
  latitude: -8.66, longitude: 115.22, is_default: false, created_at: "2026-11-01T00:00:00.000Z", updated_at: "2026-11-01T00:00:00.000Z",
  ...over,
})
type Address = ReturnType<typeof address>

/** Alamat tiruan yang ikut berubah saat ditulis. */
function addressApi(initial: Address[]): { rows: Address[]; handlers: Record<string, Handler> } {
  const store = { rows: initial, handlers: {} as Record<string, Handler> }
  store.handlers["GET /users/me/addresses"] = (route) => ok(route, store.rows)
  store.handlers["POST /users/me/addresses"] = (route, _url, request) => {
    const created = { ...address("baru", "Baru"), ...(request.postDataJSON() as object), is_default: store.rows.length === 0 }
    store.rows = [...store.rows, created]
    return ok(route, created)
  }
  for (const { id } of initial) {
    store.handlers[`PATCH /users/me/addresses/${id}`] = (route, _url, request) => {
      const body = request.postDataJSON() as Partial<Address>
      store.rows = store.rows.map((a) => (a.id === id ? { ...a, ...body } : body.is_default ? { ...a, is_default: false } : a))
      return ok(route, store.rows.find((a) => a.id === id))
    }
    store.handlers[`DELETE /users/me/addresses/${id}`] = (route) => {
      store.rows = store.rows.filter((a) => a.id !== id)
      return ok(route, { id })
    }
  }
  return store
}

const region = (page: Page, name: "Provinsi" | "Kota atau kabupaten" | "Kecamatan") =>
  page.getByRole("combobox", { name: new RegExp(`^${name}`) })
const toastWith = (page: Page, text: string) => page.locator("[data-sonner-toast]").filter({ hasText: text })
const bodyPointerEvents = (page: Page) => page.evaluate(() => getComputedStyle(document.body).pointerEvents)

// Tambah dan ubah alamat lewat modal (usulan D438, menggantikan halaman D429).
const addressDialog = (page: Page, title: "Tambah alamat" | "Ubah alamat") => page.getByRole("dialog", { name: title })
async function openNewAddress(page: Page) {
  await open(page, "/akun/alamat")
  await page.getByRole("button", { name: "Tambah alamat" }).click()
  await expect(addressDialog(page, "Tambah alamat")).toBeVisible()
  return addressDialog(page, "Tambah alamat")
}
async function openEditAddress(page: Page, label: string) {
  await open(page, "/akun/alamat")
  await page.getByRole("button", { name: `Aksi alamat ${label}` }).click()
  await page.getByRole("menuitem", { name: "Ubah" }).click()
  await expect(addressDialog(page, "Ubah alamat")).toBeVisible()
  return addressDialog(page, "Ubah alamat")
}

// ---------------------------------------------------------------------------------------------------------------
// Header tamu (usulan D424)
// ---------------------------------------------------------------------------------------------------------------

for (const width of [320, 390, 1280]) {
  test(`header tamu ${width} px: Masuk dan Daftar membawa halaman asal, tanpa geser mendatar`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto("/cari")
    const header = page.getByRole("banner")
    const login = header.getByRole("link", { name: "Masuk", exact: true })
    await expect(login).toHaveAttribute("href", "/masuk?next=%2Fcari")
    const register = header.getByRole("link", { name: "Daftar", exact: true })
    if (width < 360) await expect(register).toBeHidden()
    else {
      await expect(register).toBeVisible()
      await expect(register).toHaveAttribute("href", "/daftar?next=%2Fcari")
      expect((await register.boundingBox())!.y).toBe((await login.boundingBox())!.y)
    }
    expect(await header.evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(width)
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Profil (usulan D425)
// ---------------------------------------------------------------------------------------------------------------

test("profil: dibaca dulu, pensil membuka isian, Batal mengembalikan, Simpan menampilkan nilai server", async ({ page }) => {
  const calls = await mockApi(page, {
    handlers: { "PATCH /users/me": (route) => ok(route, { ...ME_CLIENT, full_name: "Made Baru" }) },
  })
  await open(page, "/akun")
  const edit = page.getByRole("button", { name: "Ubah profil" })
  await expect(page.getByRole("textbox", { name: "Nama lengkap" })).toHaveCount(0)
  await expect(page.getByRole("definition").filter({ hasText: ME_CLIENT.phone })).toBeVisible()

  await edit.hover()
  await expect(page.getByRole("tooltip", { name: "Ubah" })).toBeVisible()

  await edit.click()
  const name = page.getByRole("textbox", { name: "Nama lengkap" })
  await expect(name).toBeFocused()
  await name.fill("Tidak jadi")
  await page.getByRole("button", { name: "Batal" }).click()
  await expect(name).toHaveCount(0)
  await expect(edit).toBeFocused()
  await expect(page.getByText("Tidak jadi")).toHaveCount(0)

  await edit.click()
  await expect(name).toHaveValue(ME_CLIENT.full_name)
  await name.fill("Made Baru")
  await page.getByRole("button", { name: "Simpan profil" }).click()
  await expect(toastWith(page, "Profil tersimpan.")).toBeVisible()
  await expect(page.getByRole("definition").filter({ hasText: "Made Baru" })).toBeVisible()
  await expect(edit).toBeFocused()
  expect(Object.values(calls.bodies).flat()).toHaveLength(1)
})

// ---------------------------------------------------------------------------------------------------------------
// Wilayah berjenjang (usulan D427)
// ---------------------------------------------------------------------------------------------------------------

test("wilayah: dipilih dengan keyboard, berjenjang, dan mengganti provinsi mengosongkan yang di bawahnya", async ({ page }) => {
  await mockApi(page, { handlers: addressApi([]).handlers })
  await openNewAddress(page)
  const [province, city, district] = [region(page, "Provinsi"), region(page, "Kota atau kabupaten"), region(page, "Kecamatan")]
  await expect(city).toBeDisabled()
  await expect(district).toBeDisabled()

  await province.focus()
  await page.keyboard.type("B")
  const options = page.getByRole("option")
  await expect(options.first()).toHaveText("Bali")
  await expect(province).toHaveAttribute("aria-expanded", "true")
  await page.keyboard.press("ArrowDown")
  const active = await province.getAttribute("aria-activedescendant")
  await expect(page.locator(`[id="${active}"]`)).toHaveText("Banten")
  await page.keyboard.press("ArrowUp")
  // Enter memilih, bukan mengirim formulir.
  await page.keyboard.press("Enter")
  await expect(province).toHaveValue("Bali")
  await expect(options).toHaveCount(0)
  await expect(page.getByText("Alamat lengkap wajib diisi")).toHaveCount(0)

  await expect(city).toBeEnabled()
  await city.focus()
  await page.keyboard.press("ArrowDown")
  await expect(options).toHaveCount(9)
  await page.keyboard.press("End")
  await page.keyboard.press("Enter")
  await expect(city).toHaveValue("Kota Denpasar")

  await district.click()
  await page.getByRole("option", { name: "Denpasar Selatan" }).click()
  await expect(district).toHaveValue("Denpasar Selatan")
  await expect(district).toBeFocused()

  // Ketikan yang tidak ada di daftar kembali ke nilai terakhir, Esc menutup daftarnya saja.
  await province.fill("xyz")
  await expect(page.getByText("Tidak ada yang cocok.")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(province).toHaveValue("Bali")
  await expect(city).toHaveValue("Kota Denpasar")

  await province.fill("jawa barat")
  await page.keyboard.press("Tab")
  await expect(province).toHaveValue("Jawa Barat")
  await expect(city).toHaveValue("")
  await expect(district).toHaveValue("")
  await expect(district).toBeDisabled()
})

test("wilayah: ketikan yang belum dipilih tidak hilang diam-diam saat Simpan ditekan", async ({ page }) => {
  const store = addressApi([address("a1", "Rumah", { is_default: true })])
  const calls = await mockApi(page, { handlers: store.handlers })
  const dialog = await openEditAddress(page, "Rumah")
  const district = region(page, "Kecamatan")
  const save = dialog.getByRole("button", { name: "Simpan alamat" })

  await district.fill("Renon")
  await save.click()
  await expect(page.getByText("Pilih dari daftar, atau kosongkan.")).toBeVisible()
  await expect(district).toBeFocused()
  expect(calls.bodies["PATCH /users/me/addresses/a1"]).toBeUndefined()

  await district.fill("denpasar selatan")
  await save.click()
  await expect(dialog).toHaveCount(0)
  // "Denpasar" cocok dengan Kota Denpasar, tetapi teks lamanya tidak ditulis ulang.
  expect(calls.bodies["PATCH /users/me/addresses/a1"]![0]).toMatchObject({ district: "Denpasar Selatan", city: "Denpasar", province: "Bali" })
})

test("wilayah: alamat lama yang rancu tetap tampil dan bisa disimpan apa adanya", async ({ page }) => {
  const store = addressApi([address("a1", "Kos", { city: "Bandung", province: "Jawa Barat", district: "Coblong" })])
  const calls = await mockApi(page, { handlers: store.handlers })
  const dialog = await openEditAddress(page, "Kos")
  await expect(region(page, "Kota atau kabupaten")).toHaveValue("Bandung")
  await expect(page.getByText("Tidak ada di daftar. Biarkan, atau pilih yang sesuai.")).toBeVisible()
  await expect(region(page, "Kecamatan")).toHaveValue("Coblong")
  await dialog.getByRole("button", { name: "Simpan alamat" }).click()
  await expect(dialog).toHaveCount(0)
  expect(calls.bodies["PATCH /users/me/addresses/a1"]![0]).toMatchObject({ district: "Coblong", city: "Bandung", province: "Jawa Barat" })
})

test("wilayah: daftar yang gagal dimuat bisa diulang, dan alamat tetap bisa disimpan", async ({ page }) => {
  const store = addressApi([address("a1", "Rumah", { is_default: true })])
  await mockApi(page, { handlers: store.handlers })
  let broken = true
  await page.route("**/wilayah/*.json", (route) => (broken ? route.abort() : route.continue()))
  const dialog = await openEditAddress(page, "Rumah")
  await expect(page.getByText("Daftar wilayah belum termuat.")).toBeVisible()
  await expect(region(page, "Kota atau kabupaten")).toHaveValue("Denpasar")
  await expect(dialog.getByRole("button", { name: "Simpan alamat" })).toBeEnabled()
  broken = false
  // Peta punya "Coba lagi" sendiri karena ubinnya diblokir.
  await page.getByRole("alert").filter({ hasText: "Daftar wilayah" }).getByRole("button", { name: "Coba lagi" }).click()
  await expect(region(page, "Kota atau kabupaten")).toBeEnabled()
  await expect(page.getByText("Daftar wilayah belum termuat.")).toHaveCount(0)
})

// ---------------------------------------------------------------------------------------------------------------
// Modal dan menu alamat (usulan D438 menggantikan D429, D430)
// ---------------------------------------------------------------------------------------------------------------

test.describe("alamat", () => {
  test.use({ geolocation: { latitude: -8.6705, longitude: 115.2126 }, permissions: ["geolocation"] })

  test("tambah lewat modal: fokus di dalam modal, klik di luar tidak menutup, lalu tampil di daftar dengan toast", async ({ page }) => {
    await mockApi(page, { handlers: addressApi([]).handlers })
    const dialog = await openNewAddress(page)
    await expect(page).toHaveURL(/\/akun\/alamat$/)
    await expect(dialog.locator(":focus")).toHaveCount(1)
    // Peta ikut terpasang di dalam modal dan berukuran penuh lebar isiannya.
    const map = dialog.locator(".leaflet-container")
    await expect(map).toBeVisible()
    expect((await map.boundingBox())!.width).toBeGreaterThan(200)

    await dialog.getByRole("textbox", { name: /^Nama alamat/ }).fill("Kantor")
    await page.mouse.click(5, 5)
    await expect(dialog).toBeVisible()
    await dialog.getByRole("textbox", { name: "Alamat lengkap" }).fill("Jl. Kantor Baru No. 7")
    await dialog.getByRole("button", { name: "Pakai lokasiku" }).click()
    await expect(dialog.getByText("Titik lokasi sudah ditentukan.")).toBeVisible()
    await dialog.getByRole("button", { name: "Simpan alamat" }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole("heading", { name: "Kantor", exact: true })).toBeVisible()
    await expect(toastWith(page, "Alamat tersimpan.")).toBeVisible()
    await expect(page.getByRole("button", { name: "Tambah alamat" })).toBeFocused()
  })

  test("dari formulir pesan: modal di halaman yang sama, isian tetap, dan alamat baru langsung terpilih", async ({ page }) => {
    const listing = {
      id: LISTING, subcategory: { id: "sub-1", name: "Tukang Listrik" },
      provider: { id: "60000000-0000-4000-8000-000000000099", display_name: "Usaha Lain", business_name: "Usaha Lain", provider_type: "BUSINESS", rating_average: 0, rating_count: 0 },
      title: "Servis Listrik Rumah", description: null, price: 75000, price_unit: "PER_JOB", estimated_duration_minutes: 60,
      attributes: {}, supports_scheduled: true, supports_available_now: false, rating_average: 0, rating_count: 0, order_count: 0,
      photos: [], faqs: [], option_prices: [], reviews: [], created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z",
    }
    const calls = await mockApi(page, {
      handlers: { ...addressApi([]).handlers, [`GET /listings/${LISTING}`]: (route) => ok(route, listing) },
    })
    await open(page, `/pesan/${LISTING}`)
    await page.getByRole("combobox", { name: "Tanggal" }).click()
    await page.getByRole("option").nth(2).click()
    const date = await page.getByRole("combobox", { name: "Tanggal" }).textContent()
    await page.getByRole("combobox", { name: "Jam" }).click()
    await page.getByRole("option", { name: "10.15" }).click()
    await page.getByRole("textbox", { name: /^Catatan untuk pekerja/ }).fill("Pagar hijau")

    const add = page.getByRole("button", { name: "Tambah alamat" })
    await add.click()
    const dialog = addressDialog(page, "Tambah alamat")
    await expect(dialog).toBeVisible()
    await dialog.getByRole("textbox", { name: "Alamat lengkap" }).fill("Jl. Kantor Baru No. 7")
    await dialog.getByRole("button", { name: "Pakai lokasiku" }).click()
    await expect(dialog.getByText("Titik lokasi sudah ditentukan.")).toBeVisible()
    // Simpan di modal tidak ikut mengirim formulir pesan di belakangnya.
    await dialog.getByRole("button", { name: "Simpan alamat" }).click()

    await expect(dialog).toHaveCount(0)
    await expect(page).toHaveURL(new RegExp(`/pesan/${LISTING}$`))
    await expect(page.getByRole("textbox", { name: /^Catatan untuk pekerja/ })).toHaveValue("Pagar hijau")
    await expect(page.getByRole("combobox", { name: "Tanggal" })).toHaveText(date!)
    await expect(page.getByRole("combobox", { name: "Jam" })).toHaveText("10.15")
    await expect(page.getByRole("radio", { name: /Jl\. Kantor Baru No\. 7/ })).toBeChecked()
    expect(Object.keys(calls.bodies)).toEqual(["POST /users/me/addresses"])
  })
})

test("rute lama /akun/alamat/baru dan /akun/alamat/[id]/ubah dialihkan ke Alamat tersimpan", async ({ page }) => {
  await mockApi(page, { handlers: addressApi([address("a1", "Rumah")]).handlers })
  for (const path of ["/akun/alamat/baru", "/akun/alamat/a1/ubah"]) {
    await open(page, path)
    await page.waitForURL((url) => url.pathname === "/akun/alamat")
    await expect(page.getByRole("heading", { name: "Rumah", exact: true })).toBeVisible()
  }
})

test("menu alamat: Ubah membuka modal terisi, Jadikan utama, dan Hapus; fokus kembali dan halaman tetap bisa diklik", async ({ page }) => {
  const store = addressApi([address("a1", "Rumah", { is_default: true }), address("a2", "Kantor")])
  await mockApi(page, { handlers: store.handlers })
  await open(page, "/akun/alamat")
  const home = page.getByRole("button", { name: "Aksi alamat Rumah" })
  const office = page.getByRole("button", { name: "Aksi alamat Kantor" })

  await home.click()
  await expect(page.getByRole("menuitem")).toHaveText(["Ubah", "Hapus"])
  await page.getByRole("menuitem", { name: "Ubah" }).click()
  const edit = addressDialog(page, "Ubah alamat")
  await expect(edit.getByRole("textbox", { name: "Alamat lengkap" })).toHaveValue("Jl. Rumah No. 1")
  await page.keyboard.press("Escape")
  await expect(edit).toHaveCount(0)
  await expect(home).toBeFocused()
  expect(await bodyPointerEvents(page)).toBe("auto")

  await office.click()
  await page.getByRole("menuitem", { name: "Jadikan utama" }).click()
  await expect(toastWith(page, "Kantor jadi alamat utama.")).toBeVisible()
  await expect(office).toBeFocused()

  await home.click()
  await page.getByRole("menuitem", { name: "Hapus" }).click()
  const dialog = page.getByRole("alertdialog")
  await expect(dialog).toBeVisible()
  await dialog.getByRole("button", { name: "Batal" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(home).toBeFocused()
  expect(await bodyPointerEvents(page)).toBe("auto")

  await home.click()
  await page.getByRole("menuitem", { name: "Hapus" }).click()
  await dialog.getByRole("button", { name: "Hapus alamat" }).click()
  await expect(home).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Tambah alamat" })).toBeFocused()
  expect(await bodyPointerEvents(page)).toBe("auto")
})

// ---------------------------------------------------------------------------------------------------------------
// Toast (usulan D428)
// ---------------------------------------------------------------------------------------------------------------

test("toast di 1280 px: kanan atas di bawah header, dan di kiri panel Asisten yang terbuka", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mockApi(page, { handlers: { "PATCH /users/me": (route) => ok(route, ME_CLIENT) } })
  await open(page, "/akun")
  const save = async () => {
    await page.getByRole("button", { name: "Simpan profil" }).click()
    const toast = toastWith(page, "Profil tersimpan.").first()
    await expect(toast).toBeVisible()
    // Toast masuk dengan geseran; tunggu sampai diam.
    await page.waitForTimeout(600)
    return (await toast.boundingBox())!
  }
  const header = (await page.getByRole("banner").boundingBox())!
  const edit = page.getByRole("button", { name: "Ubah profil" })
  await edit.click()
  const box = await save()
  expect(box.y).toBeGreaterThanOrEqual(header.y + header.height)
  expect(box.y).toBeLessThan(120)
  expect(box.x + box.width).toBeGreaterThan(1200)
  await expect(toastWith(page, "Profil tersimpan.")).toHaveCount(0)

  // Dibuka dulu, karena panel Asisten menutupi pensilnya.
  await edit.click()
  await page.getByRole("button", { name: "Tanya Asisten" }).click()
  const panel = page.locator("[data-assistant-panel]")
  await expect(panel).toBeVisible()
  const shifted = await save()
  expect(shifted.x + shifted.width).toBeLessThanOrEqual((await panel.boundingBox())!.x)
})

// ---------------------------------------------------------------------------------------------------------------
// Profil penyedia (usulan D431). Membaca API dev saja.
// ---------------------------------------------------------------------------------------------------------------

test("profil penyedia: jasa tampil sebagai kartu milik penyedia itu saja", async ({ page, request }) => {
  const first = (await (await request.get(`${API}/listings?limit=1&sort=popular`)).json()) as { data: { provider: { id: string } }[] }
  const provider = first.data[0]!.provider.id
  const expected = (await (await request.get(`${API}/listings?provider_id=${provider}&sort=popular&limit=12`)).json()) as { data: { id: string }[] }
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(`/penyedia/${provider}`)
  const section = page.getByRole("main").locator("section").filter({ has: page.getByRole("heading", { level: 2, name: "Jasa", exact: true }) })
  const links = section.locator('a[href^="/listing/"]')
  await expect(links).toHaveCount(expected.data.length)
  expect(await links.evaluateAll((all) => all.map((a) => a.getAttribute("href")))).toEqual(expected.data.map((l) => `/listing/${l.id}`))

  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test("formulir auth: contoh isian ada, kata sandi tidak", async ({ page }) => {
  await page.goto("/daftar")
  await expect(page.locator('input[name="email"]')).toHaveAttribute("placeholder", "contoh@gmail.com")
  await expect(page.locator('input[name="phone"]')).toHaveAttribute("placeholder", "0812 3456 7890")
  await expect(page.locator('input[name="password"]')).not.toHaveAttribute("placeholder", /.+/)
})

test("alamat gagal disimpan: galat tampil di formulir dan isiannya tetap", async ({ page }) => {
  const store = addressApi([address("a1", "Rumah")])
  store.handlers["PATCH /users/me/addresses/a1"] = (route) => fail(route, 500, "INTERNAL_ERROR")
  await mockApi(page, { handlers: store.handlers })
  const dialog = await openEditAddress(page, "Rumah")
  const line = dialog.getByRole("textbox", { name: "Alamat lengkap" })
  await line.fill("Jl. Pindah No. 9")
  await dialog.getByRole("button", { name: "Simpan alamat" }).click()
  await expect(dialog.getByRole("form", { name: "Ubah alamat" }).getByRole("alert").first()).toBeVisible()
  await expect(line).toHaveValue("Jl. Pindah No. 9")
  await expect(dialog).toBeVisible()
})
