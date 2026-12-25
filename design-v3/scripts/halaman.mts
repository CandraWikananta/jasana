// Halaman dan data untuk screenshot perbandingan redesign v3. Sesi palsu dan API tiruan dari e2e/api-tiruan.ts, jadi
// tidak ada login dan tidak ada data yang ditulis. Jasa dan kategori dibaca dari API dev (hanya GET).
import { createRequire } from "node:module"
import { pathToFileURL, fileURLToPath } from "node:url"
const WEB = fileURLToPath(new URL("../../apps/web", import.meta.url))
const require_ = createRequire(pathToFileURL(WEB + "/package.json"))
export const { chromium } = require_("@playwright/test") as typeof import("@playwright/test")
const mod: any = await import(pathToFileURL(WEB + "/e2e/api-tiruan.ts").href)
const T = mod.default ?? mod
const { mockApi, ok, ME_CLIENT, ME_OWNER, ME_ADMIN, PROVIDER_DETAIL, PROV } = T
const WEB_URL = "http://localhost:3100"
const API = "http://localhost:3000/api/v1"
/** Jam semua gambar dikunci, supaya tanggal dan hitung mundur "sebelum" dan "sesudah" sama. */
export const JAM = Date.parse("2026-12-26T00:02:00+08:00")

async function pub(path: string) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(API + path)
    if (r.ok) return (await r.json()) as any
    await new Promise((s) => setTimeout(s, 400))
  }
  throw new Error("GET gagal " + path)
}
const LID = "076aec99-8956-48df-8e15-dc93225b7802"
const list = await pub("/listings?limit=12&sort=rating")
const cats = await pub("/categories")
const detail = await pub("/listings/" + LID)
const attrs = await pub(`/subcategories/${detail.data.subcategory.id}/attributes`)
const settings = await pub("/settings")
const iso = (min: number) => new Date(JAM + min * 60_000).toISOString()
const lsum = { id: LID, title: detail.data.title }
const oid = (n: number) => `40000000-0000-4000-8000-0000000000b${n}`
const order = (n: number, o: Record<string, unknown> = {}) => ({
  id: oid(n), order_number: `JSN-20261225-000${n}`, status: "PENDING_ACCEPTANCE", booking_mode: "AVAILABLE_NOW",
  scheduled_at: null, depart_available_at: null, client_id: "c1", client_name: "Ayu Lestari",
  provider: { id: PROV, business_name: "Bali Sejuk Teknik", provider_type: "BUSINESS" }, listing: lsum,
  assigned_worker: null, crew: [],
  service: { address: "Jl. Tukad Badung No. 21, Renon, Denpasar Selatan", latitude: -8.675, longitude: 115.232, notes: "Pagar hitam, dekat minimarket", location_source: "SAVED_ADDRESS", location_accuracy_m: null },
  duration_minutes: 120, attributes: {},
  price: { listing_base_amount: 80000, options: [{ attribute_key: "isi_freon", label: "Isi Freon", option_value: null, quantity: 1, unit_delta: 130000, amount: 130000 }], options_amount: 130000, total_amount: 210000, platform_fee: 21000, provider_earning: 189000 },
  response_deadline_at: iso(4), payment_deadline_at: null, payment: null, accepted_at: null, paid_at: null, started_at: null, completed_at: null,
  settlement_due_at: null, verification_expires_at: null, verification_locked_until: null, verification_attempts_left: null, dispute: null, refund: null,
  late_payment: null, has_review: false, review: null, review_deadline_at: null, cancelled_at: null, cancelled_by: null, cancellation_reason: null,
  created_at: iso(-3), updated_at: iso(-3), ...o,
})
const wita = (days: number, hour: number) => { const d = new Date(JAM + 8 * 3600_000 + days * 86400_000); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour - 8)).toISOString() }
const sched = (n: number, name: string, title: string, days: number, hour: number, extra = {}) => order(n, { booking_mode: "SCHEDULED", client_name: name, listing: { id: LID, title }, scheduled_at: wita(days, hour), depart_available_at: wita(days, hour - 1), response_deadline_at: iso(180), ...extra })
const clientOrder = order(1, {
  client_id: "u1", provider: { id: PROV, business_name: "Listrik Dewata", provider_type: "BUSINESS" },
  status: "ACCEPTED", assigned_worker: { id: "w2", name: "Kadek Surya" }, accepted_at: iso(-2), payment_deadline_at: iso(8),
  payment: { status: "PENDING", amount: 210000, invoice_url: "https://contoh.invalid/invoice", expires_at: iso(8), paid_at: null },
})
const hist = [
  { id: "h1", from_status: null, to_status: "PENDING_ACCEPTANCE", actor: "CLIENT", changed_by_user_id: "u1", reason: null, created_at: iso(-5) },
  { id: "h2", from_status: "PENDING_ACCEPTANCE", to_status: "ACCEPTED", actor: "PROVIDER", changed_by_user_id: "u2", reason: null, created_at: iso(-2) },
]
const orders = (rows: any[]) => (route: any, url: URL) => {
  const st = (url.searchParams.get("status") ?? "").split(",").filter(Boolean)
  const d = rows.filter((r) => !st.length || st.includes(r.status))
  return ok(route, d, { page: 1, limit: 20, total: d.length })
}
const member = {
  id: "w1", display_name: "Kadek Surya", is_owner: false, membership_status: "ACTIVE", accepts_assignments: true, is_available: true,
  listings: [{ ...lsum, status: "ACTIVE" }], user: { id: "u1", full_name: "Kadek Surya" }, experience_note: null, created_at: iso(-90000), approved_at: iso(-80000),
  provider_profile_id: PROV, current_latitude: -8.65, current_longitude: 115.21, location_updated_at: iso(-1), provider: { id: PROV, business_name: "Bali Sejuk Teknik", provider_type: "BUSINESS" },
}
const EID = "5f0c1d2e-3a4b-4c5d-8e6f-7a8b9c0d1e2f"
const owned = {
  ...detail.data, id: EID, status: "DRAFT", attributes_need_update: false, workers: [{ id: "w-own", display_name: "Made Wirawan" }],
  option_prices: detail.data.option_prices.map((o: any) => ({ ...o, is_offered: true })), reviews: undefined,
}
const wd = (n: number, name: string, amount: number, bank = "ID_BCA") => ({
  id: `70000000-0000-4000-8000-00000000000${n}`, amount, admin_fee: 5000, net_amount: amount - 5000, bank_code: bank, bank_account_number: "12345678" + n + "0",
  bank_account_name: name, status: "REQUESTED", failure_code: null, rejection_reason: null, reviewed_at: null, completed_at: null, reversed_at: null,
  created_at: iso(-600 * n), xendit_payout_id: null, xendit_payout_status: null, provider: { id: PROV, business_name: name },
})
const wds = [wd(1, "Bali Sejuk Teknik", 850000), wd(2, "Ubud Moto Care", 1250000, "ID_MANDIRI"), wd(3, "Listrik Dewata", 420000, "ID_BRI"), wd(4, "Seminyak Car Wash", 2100000), wd(5, "Salon Ayu Kerobokan", 675000, "ID_BNI"), wd(6, "Dapur Bu Ketut", 300000)]
const trx = (n: number, type: string, av: number, pe: number, avAfter: number, peAfter: number) => ({ id: `t${n}`, order_id: type.startsWith("ESCROW") ? oid(n) : null, order_number: type.startsWith("ESCROW") ? `JSN-20261224-000${n}` : null, withdrawal_id: null, type, amount_available_delta: av, amount_pending_delta: pe, balance_available_after: avAfter, balance_pending_after: peAfter, description: null, created_at: iso(-300 * n) })
const ledger = [trx(1, "ESCROW_HOLD", 0, 189000, 1850000, 420000), trx(2, "ESCROW_RELEASE", 270000, -270000, 1850000, 231000), trx(3, "WITHDRAWAL", -850000, 0, 1580000, 501000)]
const angkaHari = (n: number) => ({ order_masuk: n, order_masuk_available_now: Math.ceil(n / 2), order_masuk_scheduled: Math.floor(n / 2), order_dibayar: n - 1, nilai_dibayar: (n - 1) * 210000, order_selesai: n - 2, order_batal: 1, order_direfund: 0 })
const laporan = { period: { from: "2026-12-20", to: "2026-12-25" }, rows: [6, 9, 7, 11, 8, 5].map((n, i) => ({ tanggal: `2026-12-${20 + i}`, ...angkaHari(n) })), totals: angkaHari(46) }
const me = (base: any, name: string, x = {}) => ({ ...base, full_name: name, ...x })
const publik = {
  "GET /listings": (r: any) => ok(r, list.data, list.meta), "GET /categories": (r: any) => ok(r, cats.data, cats.meta),
  [`GET /listings/${LID}`]: (r: any) => ok(r, detail.data), [`GET /subcategories/${detail.data.subcategory.id}/attributes`]: (r: any) => ok(r, attrs.data),
  "GET /settings": (r: any) => ok(r, settings.data),
}
const owner = me(ME_OWNER, "Made Wirawan")
const provider = { "GET /providers/me": (r: any) => ok(r, { ...PROVIDER_DETAIL, business_name: "Bali Sejuk Teknik" }) }
export const PAGES: Record<string, { url: string; me: any; h: any }> = {
  beranda: { url: "/", me: null, h: publik },
  cari: { url: "/cari", me: null, h: publik },
  "detail-jasa": { url: `/listing/${LID}`, me: null, h: publik },
  "formulir-pesan": { url: `/pesan/${LID}`, me: me(ME_CLIENT, "Ayu Lestari"), h: { ...publik, "GET /users/me/addresses": (r: any) => ok(r, [{ id: "a1", label: "Rumah", address_line: "Jl. Tukad Badung No. 21, Renon", district: "Denpasar Selatan", city: "Kota Denpasar", province: "Bali", postal_code: "80226", latitude: -8.675, longitude: 115.232, is_default: true, created_at: iso(-9000), updated_at: iso(-9000) }]) } },
  "detail-pesanan": { url: `/pesanan/${oid(1)}`, me: me(ME_CLIENT, "Ayu Lestari"), h: { ...publik, [`GET /orders/${oid(1)}`]: (r: any) => ok(r, clientOrder), [`GET /orders/${oid(1)}/history`]: (r: any) => ok(r, hist) } },
  "dasbor-usaha": { url: "/usaha", me: owner, h: { ...provider, "GET /orders": orders([order(2), order(3, { client_name: "Komang Dewi", response_deadline_at: iso(3) }), sched(4, "Putu Arya", "Servis AC Rumah dan Kantor", 1, 9), sched(5, "Nyoman Sari", "Bongkar Pasang dan Perbaikan AC", 2, 14)]), "GET /providers/me/wallet": (r: any) => ok(r, { balance_available: 1850000, balance_pending: 420000, currency: "IDR" }), "GET /providers/me/workers": (r: any, u: URL) => ok(r, u.searchParams.get("membership_status") === "PENDING" ? [] : [{ ...member, id: "w-own", is_owner: true, display_name: "Made Wirawan" }, member]) } },
  "editor-jasa": { url: `/usaha/jasa/${EID}`, me: owner, h: { ...publik, ...provider, [`GET /providers/me/listings/${EID}`]: (r: any) => ok(r, owned), "GET /providers/me/workers": (r: any, u: URL) => ok(r, u.searchParams.get("membership_status") === "PENDING" ? [] : [{ ...member, id: "w-own", is_owner: true, display_name: "Made Wirawan" }, member]) } },
  "beranda-pekerja": { url: "/pekerja", me: me(ME_CLIENT, "Kadek Surya", { worker: { id: "w1", provider_profile_id: PROV, is_owner: false } }), h: { "GET /workers/me": (r: any) => ok(r, member), "GET /orders": orders([order(6), sched(7, "Putu Arya", "Servis AC Rumah dan Kantor", 1, 9, { status: "PAID", assigned_worker: { id: "w1", name: "Kadek Surya" } }), sched(8, "Nyoman Sari", "Bongkar Pasang dan Perbaikan AC", 2, 14, { status: "PAID", assigned_worker: { id: "w1", name: "Kadek Surya" } })]) } },
  "admin-pencairan": { url: "/admin/pencairan", me: me(ME_ADMIN, "Admin Jasana"), h: { "GET /admin/withdrawals": (r: any, url: URL) => { const s = url.searchParams.get("status"); const d = wds.filter((w) => !s || w.status === s); return ok(r, d, { page: 1, limit: 20, total: d.length }) } } },
}
const tambahan = {
  masuk: { url: "/masuk", me: null, h: publik },
  akun: { url: "/akun", me: me(ME_CLIENT, "Ayu Lestari"), h: publik },
  "daftar-pesanan": { url: "/pesanan", me: me(ME_CLIENT, "Ayu Lestari"), h: { ...publik, "GET /orders": orders([clientOrder, sched(9, "Ayu Lestari", "Servis AC Rumah dan Kantor", 2, 10, { client_id: "u1", status: "PAID", assigned_worker: { id: "w2", name: "Kadek Surya" } })]) } },
  "saldo-usaha": { url: "/usaha/saldo", me: owner, h: { ...provider, ...publik, "GET /providers/me/wallet": (r: any) => ok(r, { balance_available: 1850000, balance_pending: 420000, currency: "IDR" }), "GET /providers/me/withdrawals": (r: any) => ok(r, wds.slice(0, 2), { page: 1, limit: 20, total: 2 }), "GET /providers/me/wallet/transactions": (r: any) => ok(r, ledger, { page: 1, limit: 20, total: ledger.length }) } },
  "pekerja-usaha": { url: "/usaha/pekerja", me: owner, h: { ...provider, "GET /providers/me/workers": (r: any, u: URL) => ok(r, u.searchParams.get("membership_status") === "PENDING" ? [] : [{ ...member, id: "w-own", is_owner: true, display_name: "Made Wirawan" }, member]) } },
  "admin-laporan": { url: "/admin/laporan", me: me(ME_ADMIN, "Admin Jasana"), h: { "GET /admin/reports/transactions": (r: any) => ok(r, laporan) } },
  asisten: { url: "/asisten", me: null, h: publik },
} as typeof PAGES
PAGES["tugas-pekerja"] = { ...PAGES["beranda-pekerja"], url: "/pekerja/tugas" }
Object.assign(PAGES, tambahan)
/** Sembilan halaman Fase A. Sisanya halaman tambahan yang ikut berubah karena token. */
export const HALAMAN_UTAMA = ["beranda", "cari", "detail-jasa", "formulir-pesan", "detail-pesanan", "dasbor-usaha", "editor-jasa", "beranda-pekerja", "admin-pencairan"]

export async function openPage(browser: any, name: string, width: number, context?: any) {
  const p = PAGES[name]
  const ctx = context ?? (await browser.newContext({ viewport: { width, height: width < 700 ? 844 : 900 }, deviceScaleFactor: width < 700 ? 2 : 1, isMobile: width < 700, hasTouch: width < 700, locale: "id-ID", timezoneId: "Asia/Makassar", geolocation: { latitude: -8.65, longitude: 115.21 }, permissions: p.me?.worker && !p.me.provider ? ["geolocation"] : [] }))
  const page = await ctx.newPage()
  await page.setViewportSize({ width, height: width < 700 ? 844 : 900 })
  // Sembunyikan lencana devtools Next, bukan bagian produk.
  await page.addInitScript({ content: "addEventListener(\"DOMContentLoaded\",()=>{const s=document.createElement(\"style\");s.textContent=\"nextjs-portal{display:none!important}\";document.head.append(s)})" })
  await page.clock.setFixedTime(JAM)
  const errors: string[] = []
  page.on("pageerror", (e: Error) => errors.push(e.message.slice(0, 160)))
  if (p.me) await mockApi(page, { me: p.me, handlers: p.h })
  // Ubin peta asli supaya gambar mewakili tampilan sebenarnya (mockApi memblokirnya).
  await page.route(/\/\d+\/\d+\/\d+(@2x)?\.png/, (r: any) => r.continue())
  await page.goto(WEB_URL + p.url, { waitUntil: "load" })
  await page.waitForTimeout(3500)
  // Editor: langkah 1 (formulir) lebih mewakili daripada langkah Tayangkan.
  if (name === "editor-jasa") { await page.getByRole("navigation", { name: "Langkah jasa" }).getByRole("button", { name: /^Langkah 1,/ }).click(); await page.waitForTimeout(600) }
  // Gulir supaya gambar lazy termuat, lalu kembali ke atas.
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)) } scrollTo(0, 0) })
  await page.waitForFunction(() => [...document.images].filter((i) => i.offsetParent).every((i) => i.complete), null, { timeout: 15000 }).catch(() => errors.push("gambar belum selesai dimuat"))
  await page.waitForTimeout(500)
  return { page, ctx, errors }
}
