import { expect, test, type Page, type Route } from "@playwright/test"

// Kelola pekerja dan lamaran pekerja (W4c) dengan sesi dan API TIRUAN (page.route): tanpa login, tanpa menulis
// data. /penyedia/[id] dirender server dari API sungguhan (usaha uji W4a, hanya dibaca), sedangkan /auth/me dan
// kiriman lamaran di browser ditiru.

const CORS = {
  "access-control-allow-origin": "http://localhost:3100",
  "access-control-allow-credentials": "true",
  "access-control-allow-headers": "content-type,authorization",
  "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
}
const PROV = "prov-uji"
/** Usaha uji W4a (BUSINESS, VERIFIED) di basis data dev: hanya dibaca oleh render server /penyedia/[id]. */
const REAL_PROVIDER = "8b0ef31a-b944-4da9-adca-7bd522c90492"
const L1 = "10000000-0000-4000-8000-000000000001"
const L2 = "10000000-0000-4000-8000-000000000002"
const LISTINGS = [
  { id: L1, title: "Servis Listrik Rumah", status: "ACTIVE" },
  { id: L2, title: "Pasang Stop Kontak", status: "DRAFT" },
]

const base = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  provider_profile_id: PROV,
  user: { id: `u-${id}`, full_name: name, email: "x@contoh.id", phone: "+62" },
  display_name: name,
  photo_url: null,
  experience_note: null,
  is_owner: false,
  membership_status: "ACTIVE",
  accepts_assignments: true,
  is_available: false,
  created_at: "2026-12-01T02:00:00.000Z",
  approved_at: "2026-12-01T03:00:00.000Z",
  listings: [],
  ...extra,
})

const WORKERS = [
  base("w-own", "Pemilik Uji", { is_owner: true, listings: [LISTINGS[0]] }),
  base("w-made", "Made Pekerja", { listings: [LISTINGS[0]] }),
  base("w-p1", "Kadek Pelamar", {
    membership_status: "PENDING",
    approved_at: null,
    experience_note: "Tiga tahun pasang instalasi listrik rumah.",
    listings: [LISTINGS[0]],
    created_at: "2026-12-02T02:00:00.000Z",
  }),
  base("w-p2", "Komang Pelamar", { membership_status: "PENDING", approved_at: null, created_at: "2026-12-03T02:00:00.000Z" }),
]

type Responder = (route: Route, body: unknown) => Promise<void> | void
interface Mocks {
  providerType?: "BUSINESS" | "INDIVIDUAL"
  me?: Record<string, unknown>
  actions?: Record<string, Responder>
}

const ME = (type: "BUSINESS" | "INDIVIDUAL", extra: Record<string, unknown> = {}) => ({
  id: "u1",
  full_name: "Pemilik Uji",
  email: "uji@contoh.id",
  pending_email: null,
  phone: "+6281234567890",
  role: "CLIENT",
  avatar_url: null,
  email_verified: true,
  email_verified_at: "2026-11-01T00:00:00.000Z",
  created_at: "2026-11-01T00:00:00.000Z",
  provider: { id: PROV, provider_type: type, verification_status: "VERIFIED" },
  worker: { id: "w-own", provider_profile_id: PROV, is_owner: true },
  ...extra,
})

const ok = (route: Route, data: unknown, meta?: unknown) => route.fulfill({ headers: CORS, json: { success: true, data, ...(meta ? { meta } : {}) } })
const fail = (route: Route, status: number, code: string, details: unknown[] = []) =>
  route.fulfill({ status, headers: CORS, json: { success: false, error: { code, message: code, details } } })

async function mock(page: Page, mocks: Mocks = {}) {
  const type = mocks.providerType ?? "BUSINESS"
  await page.context().addCookies([{ name: "jasana_sesi", value: "1", url: "http://localhost:3100" }])
  await page.route("**/api/session/refresh", (route) => route.fulfill({ json: { success: true, data: { access_token: "uji", expires_in: 900 } } }))
  await page.route("**/socket.io/**", () => undefined)
  await page.route("**/api/v1/**", (route: Route) => {
    const request = route.request()
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS })
    const path = new URL(request.url()).pathname.replace(/^\/api\/v1/, "")
    const key = `${request.method()} ${path}`
    const action = mocks.actions?.[key]
    if (action) return action(route, request.postDataJSON())
    if (path === "/auth/me") return ok(route, mocks.me ?? ME(type))
    if (path === "/providers/me")
      return ok(route, { id: PROV, provider_type: type, requested_provider_type: null, verification_status: "VERIFIED", documents: [], missing_documents: [] })
    if (path === "/providers/me/workers") return ok(route, WORKERS)
    if (path === "/providers/me/listings") return ok(route, LISTINGS, { page: 1, limit: 100, total: 2 })
    return ok(route, [], { page: 1, limit: 20, total: 0 })
  })
}

async function open(page: Page, url: string) {
  await page.goto(url, { waitUntil: "load" })
  // Klik sebelum hidrasi tidak mengirim apa-apa (pelajaran W4a).
  await page.waitForTimeout(2000)
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
})

test("usaha perorangan melihat ajakan naik tipe (D47)", async ({ page }) => {
  await mock(page, { providerType: "INDIVIDUAL" })
  await open(page, "/usaha/pekerja")
  await expect(page.getByRole("heading", { name: "Tambah pekerja" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Ajukan naik tipe" })).toHaveAttribute("href", "/usaha/profil#judul-tipe-usaha")
  await expect(page.getByRole("tab")).toHaveCount(0)
})

test("Setujui mengirim centangan yang sudah diubah pemilik (D52)", async ({ page }) => {
  let sent: unknown = null
  await mock(page, {
    actions: {
      "POST /providers/me/workers/w-p1/approve": (route, body) => {
        sent = body
        return ok(route, { ...WORKERS[2], membership_status: "ACTIVE" })
      },
    },
  })
  await open(page, "/usaha/pekerja")
  await expect(page.getByRole("tab", { name: /Pelamar/ })).toContainText("2")
  const rows = page.getByRole("list", { name: "Pelamar" }).getByRole("listitem")
  await expect(rows.first()).toContainText("Kadek Pelamar")
  await rows.first().getByRole("button", { name: "Tinjau lamaran" }).click()
  const sheet = page.getByRole("dialog", { name: "Kadek Pelamar" })
  await expect(sheet).toContainText("Tiga tahun pasang instalasi listrik rumah.")
  await expect(sheet.getByRole("checkbox", { name: /Servis Listrik Rumah/ })).toBeChecked()
  await sheet.getByRole("checkbox", { name: /Servis Listrik Rumah/ }).uncheck()
  await expect(sheet).toContainText("Tanpa jasa, pekerja ini belum bisa ditugaskan")
  await sheet.getByRole("checkbox", { name: /Pasang Stop Kontak/ }).check()
  await sheet.getByRole("button", { name: "Setujui" }).click()
  await expect(sheet).toBeHidden()
  expect(sent).toEqual({ listing_ids: [L2] })
  await expect(page.getByText("Kadek Pelamar sekarang pekerja aktif.")).toBeVisible()
})

test("Tolak dengan alasan, galat 409 tampil di dialog", async ({ page }) => {
  const sent: unknown[] = []
  await mock(page, {
    actions: {
      "POST /providers/me/workers/w-p2/reject": (route, body) => {
        sent.push(body)
        return sent.length === 1 ? fail(route, 409, "WORKER_MEMBERSHIP_CONFLICT") : ok(route, { ...WORKERS[3], membership_status: "REJECTED" })
      },
    },
  })
  await open(page, "/usaha/pekerja")
  await page.getByRole("list", { name: "Pelamar" }).getByRole("listitem").nth(1).getByRole("button", { name: "Tinjau lamaran" }).click()
  await page.getByRole("dialog", { name: "Komang Pelamar" }).getByRole("button", { name: "Tolak" }).click()
  const dialog = page.getByRole("alertdialog", { name: /Tolak lamaran Komang Pelamar/ })
  await dialog.getByLabel("Alasan (opsional)").fill("Belum ada jasa yang cocok")
  await dialog.getByRole("button", { name: "Tolak lamaran" }).click()
  await expect(dialog.getByRole("alert")).toContainText("Lamaran ini sudah diproses")
  await dialog.getByRole("button", { name: "Tolak lamaran" }).click()
  await expect(dialog).toBeHidden()
  expect(sent).toEqual([{ reason: "Belum ada jasa yang cocok" }, { reason: "Belum ada jasa yang cocok" }])
})

test("Bisa ditugaskan ditolak server tetap menyala dan menampilkan alasannya (H27)", async ({ page }) => {
  await mock(page, {
    actions: { "PATCH /providers/me/workers/w-made/assignments-setting": (route) => fail(route, 409, "PROVIDER_HAS_NO_ACTIVE_WORKER") },
  })
  await open(page, "/usaha/pekerja?tab=aktif")
  const made = page.getByRole("list", { name: "Pekerja aktif" }).getByRole("listitem").nth(1)
  await expect(made).toContainText("Made Pekerja")
  const toggle = made.getByRole("switch", { name: "Bisa ditugaskan" })
  await toggle.click()
  await expect(made.getByRole("alert")).toContainText("minimal satu pekerja aktif")
  await expect(toggle).toBeChecked()
  // Pemilik tidak punya tombol Keluarkan.
  await expect(page.getByRole("list", { name: "Pekerja aktif" }).getByRole("listitem").first().getByRole("button", { name: /Keluarkan/ })).toHaveCount(0)
})

test("Keluarkan ditolak karena pesanan berjalan lalu karena jasa tanpa pekerja", async ({ page }) => {
  let calls = 0
  await mock(page, {
    actions: {
      "DELETE /providers/me/workers/w-made": (route) => {
        calls += 1
        return calls === 1
          ? fail(route, 409, "WORKER_HAS_INFLIGHT_ORDER")
          : fail(route, 409, "LISTING_HAS_NO_WORKER", [{ path: "listing_id", message: `${L1} (Servis Listrik Rumah)` }])
      },
    },
  })
  await open(page, "/usaha/pekerja?tab=aktif")
  await page.getByRole("button", { name: "Keluarkan Made Pekerja" }).click()
  const dialog = page.getByRole("alertdialog", { name: "Keluarkan Made Pekerja?" })
  await dialog.getByRole("button", { name: "Keluarkan" }).click()
  await expect(dialog.getByRole("alert")).toContainText("penanggung jawab atau pendamping")
  await dialog.getByRole("button", { name: "Keluarkan" }).click()
  await expect(dialog.getByRole("alert")).toContainText("Jasa: Servis Listrik Rumah.")
})

test("Atur jasa mengirim seluruh pemetaan pekerja", async ({ page }) => {
  let sent: unknown = null
  await mock(page, {
    actions: {
      "PUT /providers/me/workers/w-made/listings": (route, body) => {
        sent = body
        return ok(route, { ...WORKERS[1], listings: LISTINGS })
      },
    },
  })
  await open(page, "/usaha/pekerja?tab=aktif")
  await page.getByRole("button", { name: "Atur jasa Made Pekerja" }).click()
  const sheet = page.getByRole("dialog", { name: "Jasa Made Pekerja" })
  await sheet.getByRole("checkbox", { name: /Pasang Stop Kontak/ }).check()
  await sheet.getByRole("button", { name: "Simpan jasa" }).click()
  await expect(sheet).toBeHidden()
  expect(sent).toEqual({ listing_ids: [L1, L2] })
})

test("Sheet tinjau dibuang saat halaman ditinggal (D263)", async ({ page }) => {
  await mock(page)
  await open(page, "/usaha/pekerja")
  await page.getByRole("list", { name: "Pelamar" }).getByRole("listitem").first().getByRole("button", { name: "Tinjau lamaran" }).click()
  await page.getByRole("dialog", { name: "Kadek Pelamar" }).getByRole("checkbox", { name: /Pasang Stop Kontak/ }).check()
  await page.goto("/usaha/saldo", { waitUntil: "load" })
  await page.goBack({ waitUntil: "load" })
  await page.waitForTimeout(1500)
  await expect(page.getByRole("dialog")).toHaveCount(0)
})

test.describe("lamaran di /penyedia/[id]", () => {
  // Render server memakai data sungguhan: jasa tayang usaha uji bisa ada atau tidak. Formulir hanya bisa diuji
  // saat ada jasa tayang (uji W4c tahap 1 menayangkannya sementara).
  let liveListings = 0
  test.beforeAll(async ({ request }) => {
    const res = await request.get(`http://localhost:3000/api/v1/providers/${REAL_PROVIDER}`)
    liveListings = ((await res.json()) as { data: { listings: unknown[] } }).data.listings.length
  })

  test("tamu diarahkan ke /masuk dengan ?lamar=1", async ({ page }) => {
    await page.route("**/socket.io/**", () => undefined)
    await open(page, `/penyedia/${REAL_PROVIDER}`)
    const link = page.getByRole("link", { name: "Lamar jadi pekerja di sini" })
    await expect(link).toHaveAttribute("href", `/masuk?next=${encodeURIComponent(`/penyedia/${REAL_PROVIDER}?lamar=1`)}`)
  })

  test("tanpa jasa tayang, orang luar melihat catatan tanpa tombol", async ({ page }) => {
    test.skip(liveListings > 0, "usaha uji sedang punya jasa tayang")
    await mock(page, { me: ME("BUSINESS", { full_name: "Calon Pekerja", provider: null, worker: null }) })
    await open(page, `/penyedia/${REAL_PROVIDER}?lamar=1`)
    await expect(page.getByText("belum punya jasa yang tayang")).toBeVisible()
    await expect(page.getByRole("dialog")).toHaveCount(0)
  })

  test("?lamar=1 membuka Sheet sendiri; email belum terverifikasi melihat ajakan verifikasi", async ({ page }) => {
    test.skip(liveListings === 0, "usaha uji belum punya jasa tayang")
    await mock(page, { me: ME("BUSINESS", { email_verified: false, email_verified_at: null, provider: null, worker: null }) })
    await open(page, `/penyedia/${REAL_PROVIDER}?lamar=1`)
    const sheet = page.getByRole("dialog", { name: "Verifikasi email dulu" })
    await expect(sheet).toContainText("uji@contoh.id")
    await sheet.getByRole("button", { name: "Nanti saja" }).click()
    await expect(sheet).toBeHidden()
    await expect.poll(() => new URL(page.url()).search).toBe("")
  })

  test("orang luar membuka formulir; tanpa jasa dicentang tidak terkirim, dengan jasa terkirim", async ({ page }) => {
    test.skip(liveListings === 0, "usaha uji belum punya jasa tayang")
    const posted: unknown[] = []
    await mock(page, {
      me: ME("BUSINESS", { full_name: "Calon Pekerja", provider: null, worker: null }),
      actions: {
        [`POST /providers/${REAL_PROVIDER}/worker-applications`]: (route, body) => {
          posted.push(body)
          return posted.length === 1 ? fail(route, 409, "WORKER_MEMBERSHIP_CONFLICT") : ok(route, {})
        },
      },
    })
    await open(page, `/penyedia/${REAL_PROVIDER}`)
    await page.getByRole("button", { name: "Lamar jadi pekerja di sini" }).click()
    const sheet = page.getByRole("dialog", { name: /Lamar ke/ })
    await expect(sheet.getByRole("textbox", { name: "Nama tampilan" })).toHaveValue("Calon Pekerja")
    await sheet.getByRole("button", { name: "Kirim lamaran" }).click()
    await expect(sheet).toContainText("Pilih minimal satu jasa")
    expect(posted).toHaveLength(0)
    await sheet.getByRole("checkbox").first().check()
    await sheet.getByRole("button", { name: "Kirim lamaran" }).click()
    await expect(sheet.getByRole("alert").first()).toContainText("masih menunggu keputusan pemilik")
    await sheet.getByRole("button", { name: "Kirim lamaran" }).click()
    await expect(sheet).toBeHidden()
    await expect(page.getByText("Lamaranmu terkirim")).toBeVisible()
    expect(posted[1]).toMatchObject({ display_name: "Calon Pekerja" })
  })

  test("pekerja aktif usaha lain tidak melihat tombol lamar", async ({ page }) => {
    await mock(page, { me: ME("BUSINESS", { provider: null, worker: { id: "w9", provider_profile_id: "lain", is_owner: false } }) })
    await open(page, `/penyedia/${REAL_PROVIDER}`)
    await expect(page.getByText("Kamu masih tercatat aktif di usaha lain")).toBeVisible()
    await expect(page.getByRole("button", { name: "Lamar jadi pekerja di sini" })).toHaveCount(0)
  })
})
