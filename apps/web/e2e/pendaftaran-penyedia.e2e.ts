import { expect, test, type Page, type Route } from "@playwright/test"
import { CORS, fail, mockApi, ok, open, PROVIDER_DETAIL } from "./api-tiruan"

// Pendaftaran penyedia R5 (usulan D433 sampai D436) dengan sesi dan API TIRUAN: tanpa login, tanpa menulis data.
// Berkas unggahan sintetis (PNG 1x1 piksel), bukan dokumen asli.

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64")
const file = (name: string) => ({ name, mimeType: "image/png", buffer: PNG })

type Doc = { id: string; document_type: string; status: string; uploaded_at: string; reviewed_at: null; note: null }
const doc = (type: string): Doc => ({ id: `d-${type}`, document_type: type, status: "PENDING", uploaded_at: "2026-12-19T03:00:00.000Z", reviewed_at: null, note: null })

/** Pengajuan tiruan yang ikut berubah saat dokumen masuk, seperti kyc.service: DRAFT menjadi PENDING saat wajib lengkap. */
function providerStore() {
  const store = {
    provider: { ...PROVIDER_DETAIL, verification_status: "DRAFT", verified_at: null, documents: [doc("KTP")] as Doc[], missing_documents: ["SELFIE_KTP", "NPWP_OR_BUSINESS_LICENSE"] },
    uploads: [] as string[],
    /** Jenis dokumen yang ditolak 500 sekali. */
    failOnce: new Set<string>(),
    reads: 0,
  }
  const missing = () => {
    const types = new Set(store.provider.documents.map((d) => d.document_type))
    return [
      ...(["KTP", "SELFIE_KTP"] as const).filter((t) => !types.has(t)),
      ...(types.has("NPWP") || types.has("BUSINESS_LICENSE") ? [] : ["NPWP_OR_BUSINESS_LICENSE"]),
    ]
  }
  const upload = (route: Route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS })
    // Multipart: jenis dokumen dibaca dari bagian document_type.
    const type = /name="document_type"\r\n\r\n([A-Z_]+)/.exec(route.request().postData() ?? "")?.[1] ?? "?"
    store.uploads.push(type)
    if (store.failOnce.delete(type)) return fail(route, 500, "INTERNAL_ERROR")
    const created = doc(type)
    store.provider = { ...store.provider, documents: [created, ...store.provider.documents] }
    store.provider.missing_documents = missing()
    if (store.provider.missing_documents.length === 0) store.provider.verification_status = "PENDING"
    return ok(route, { document: created, verification_status: store.provider.verification_status, missing_documents: store.provider.missing_documents })
  }
  return { store, upload }
}

async function mockRegistration(page: Page) {
  const { store, upload } = providerStore()
  await mockApi(page, {
    handlers: {
      "GET /providers/me": (route) => {
        store.reads++
        return ok(route, store.provider)
      },
    },
  })
  // Rute yang didaftarkan belakangan didahulukan Playwright; mockApi membaca body sebagai JSON, multipart tidak.
  await page.route("**/api/v1/providers/me/kyc-documents", upload)
  return store
}

const stepper = (page: Page) => page.getByRole("navigation", { name: "Langkah pendaftaran" })
const slot = (page: Page, title: string) => page.getByRole("group", { name: new RegExp(`^${title}`) })
const summary = (page: Page) => page.getByText(/^Dokumen wajib: \d dari \d siap\./)

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
})

test("tipe usaha: Lanjut tanpa API, langkah Profil usaha, Kembali menjaga pilihan", async ({ page }) => {
  const calls = await mockApi(page, { handlers: { "GET /providers/me": (route) => fail(route, 404, "NOT_FOUND") } })
  await open(page, "/usaha/daftar")
  await expect(stepper(page).locator('[aria-current="step"]')).toContainText("Tipe usaha")
  await expect(stepper(page)).toContainText("Langkah 1 dari 4: Tipe usaha")

  await page.getByRole("button", { name: "Lanjut" }).click()
  await expect(page.getByText("Pilih tipe usahamu.")).toBeVisible()
  await expect(stepper(page)).toContainText("Langkah 1 dari 4: Tipe usaha")
  await page.getByRole("radio", { name: /Usaha dengan pekerja/ }).check()
  await page.getByRole("button", { name: "Lanjut" }).click()
  await expect(stepper(page)).toContainText("Langkah 2 dari 4: Profil usaha")
  await expect(page.getByRole("textbox", { name: "Nama usaha" })).toBeVisible()
  // Klik Lanjut tidak boleh menjadi kirim formulir di langkah Profil usaha.
  await expect(page.getByText(/wajib diisi/)).toHaveCount(0)

  await page.getByRole("button", { name: "Kembali" }).click()
  await expect(stepper(page)).toContainText("Langkah 1 dari 4: Tipe usaha")
  await expect(page.getByRole("radio", { name: /Usaha dengan pekerja/ })).toBeChecked()
  expect(calls.all.filter((url) => url.pathname.endsWith("/providers/apply"))).toHaveLength(0)
})

test("dokumen: berkas terpilih tetap ada setelah ke Ubah data usaha lalu kembali, dan dokumen server dimuat ulang", async ({ page }) => {
  const store = await mockRegistration(page)
  await open(page, "/usaha/daftar")
  await expect(stepper(page)).toContainText("Langkah 3 dari 4: Dokumen")
  await expect(slot(page, "KTP")).toContainText("Terunggah")
  await expect(summary(page)).toHaveText("Dokumen wajib: 1 dari 3 siap.")

  await slot(page, "Swafoto dengan KTP").getByLabel("Berkas Swafoto dengan KTP").setInputFiles(file("swafoto-sintetis.png"))
  await expect(slot(page, "Swafoto dengan KTP")).toContainText("swafoto-sintetis.png")
  await expect(slot(page, "Swafoto dengan KTP")).toContainText("Belum dikirim")
  await expect(summary(page)).toHaveText("Dokumen wajib: 2 dari 3 siap.")
  await expect(page.getByText("Setelah semuanya siap, tekan Kirim untuk diperiksa admin.")).toBeVisible()

  await page.getByRole("button", { name: "Ubah data usaha" }).click()
  await expect(stepper(page)).toContainText("Langkah 1 dari 4: Tipe usaha")
  const readsBefore = store.reads
  await stepper(page).getByRole("button", { name: /^Langkah 3,/ }).click()
  await expect(stepper(page)).toContainText("Langkah 3 dari 4: Dokumen")
  await expect(slot(page, "Swafoto dengan KTP")).toContainText("swafoto-sintetis.png")
  await expect(slot(page, "Swafoto dengan KTP")).toContainText("Belum dikirim")
  await expect.poll(() => store.reads).toBeGreaterThan(readsBefore)
  expect(store.uploads).toEqual([])
})

test("Kirim: sertifikat dulu, wajib terakhir; gagal di tengah berhenti dan sisanya tetap di antrean; lalu terkirim dan langkah Status", async ({ page }) => {
  const store = await mockRegistration(page)
  store.failOnce.add("SELFIE_KTP")
  await open(page, "/usaha/daftar")

  await page.getByLabel("Berkas Swafoto dengan KTP").setInputFiles(file("swafoto-sintetis.png"))
  await slot(page, "NPWP atau izin usaha").getByRole("radio", { name: "NPWP" }).check()
  await page.getByLabel("Berkas NPWP atau izin usaha").setInputFiles(file("npwp-sintetis.png"))
  await page.getByLabel("Berkas Sertifikat").setInputFiles(file("sertifikat-sintetis.png"))
  const send = page.getByRole("button", { name: "Kirim untuk diperiksa" })

  await send.click()
  await expect(slot(page, "Swafoto dengan KTP")).toContainText("Belum terkirim")
  await expect(slot(page, "Swafoto dengan KTP").getByRole("alert")).toBeVisible()
  // Berhenti di kegagalan pertama: NPWP belum dikirim dan tetap di antrean.
  expect(store.uploads).toEqual(["CERTIFICATE", "SELFIE_KTP"])
  await expect(slot(page, "NPWP atau izin usaha")).toContainText("npwp-sintetis.png")
  await expect(slot(page, "NPWP atau izin usaha")).toContainText("Belum dikirim")
  await expect(slot(page, "Sertifikat")).toContainText("Terunggah")
  await expect(stepper(page)).toContainText("Langkah 3 dari 4: Dokumen")

  await send.click()
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Formulir pendaftaran berhasil dikirim" })).toBeVisible()
  expect(store.uploads).toEqual(["CERTIFICATE", "SELFIE_KTP", "SELFIE_KTP", "NPWP"])
  await expect(stepper(page)).toContainText("Langkah 4 dari 4: Status")
  await expect(page.getByText("Langkah berikutnya")).toBeVisible()
  await expect(page.getByRole("link", { name: "Kembali ke beranda" })).toHaveAttribute("href", "/")
  await expect(page.getByRole("link", { name: "Jelajahi jasa" })).toHaveAttribute("href", "/cari")
  // Langkah sebelumnya tidak bisa dibuka lagi setelah terkirim.
  await expect(stepper(page).getByRole("button")).toHaveCount(0)
})
