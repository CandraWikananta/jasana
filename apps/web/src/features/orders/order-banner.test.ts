import { ALLOWED_TRANSITIONS, type OrderStatus } from "@jasana/shared"
import { describe, expect, it } from "vitest"
import type { OrderDetail } from "@/types/api/order"
import { getViewer, getWorkerViewer } from "./order-actions"
import { IDS, ME, NOW, at, makeOrder } from "./order-actions.fixtures"
import { getOrderBanner } from "./order-banner"

const banner = (overrides: Partial<OrderDetail>, me = ME.client) => {
  const order = makeOrder(overrides)
  return getOrderBanner(order, getViewer(order, me), NOW)
}

describe("getOrderBanner, penampil client", () => {
  it("setiap status punya banner dengan judul dan isi", () => {
    for (const status of Object.keys(ALLOWED_TRANSITIONS) as OrderStatus[]) {
      const b = banner({ status })
      expect(b?.title, status).toBeTruthy()
      expect(b?.body, status).toBeTruthy()
    }
  })

  it("usulan D327 (D299): Terjadwal PAID lewat jadwal, banner mengajak membatalkan", () => {
    expect(banner({ status: "PAID", scheduled_at: at(-1) })).toEqual({
      tone: "warning",
      title: "Pekerja belum berangkat",
      body: "Kamu bisa membatalkan pesanan, dan dananya dikembalikan penuh.",
    })
    expect(banner({ status: "PAID", scheduled_at: at(1) })?.title).toMatch(/^Terjadwal/)
    expect(banner({ status: "PAID", booking_mode: "AVAILABLE_NOW", scheduled_at: null })?.title).toBe("Pekerja segera berangkat")
  })

  it("hitung mundur dari kolom server sesuai status", () => {
    expect(banner({ status: "PENDING_ACCEPTANCE", response_deadline_at: at(30) })?.countdown).toEqual({ until: at(30), label: "Sisa waktu konfirmasi" })
    expect(banner({ status: "ACCEPTED", payment_deadline_at: at(10) })?.countdown).toEqual({ until: at(10), label: "Batas bayar" })
    expect(banner({ status: "COMPLETED", settlement_due_at: at(60) })?.countdown?.label).toBe("Batas ajukan komplain")
    expect(banner({ status: "PAID", payment_deadline_at: at(10) })?.countdown).toBeUndefined()
  })

  it("batas lewat tapi status belum berubah: menunggu sistem, tanpa hitung mundur", () => {
    const b = banner({ status: "ACCEPTED", payment_deadline_at: at(-1) })
    expect(b).toMatchObject({ waiting: true })
    expect(b?.countdown).toBeUndefined()
  })

  it("nada mengikuti Matriks: menunggu kuning, berjalan biru, selesai teal, komplain merah, berakhir abu", () => {
    expect(banner({ status: "ACCEPTED" })?.tone).toBe("warning")
    expect(banner({ status: "ON_THE_WAY" })?.tone).toBe("info")
    expect(banner({ status: "COMPLETED" })?.tone).toBe("success")
    expect(banner({ status: "DISPUTED", dispute: { id: "d", status: "UNDER_REVIEW" } })).toMatchObject({
      tone: "destructive",
      body: "Status komplain: Ditinjau admin.",
    })
    for (const status of ["REJECTED", "EXPIRED", "PAYMENT_EXPIRED", "CANCELLED", "REFUNDED"] as const) {
      expect(banner({ status })?.tone, status).toBe("neutral")
    }
  })

  it("PAID Terjadwal menyebut jadwal, Sekarang tidak; keduanya membawa EscrowNote", () => {
    expect(banner({ status: "PAID", scheduled_at: "2026-11-19T02:00:00.000Z" })).toMatchObject({
      title: "Terjadwal Kam, 19 Nov 2026, 10.00 WITA",
      escrow: true,
    })
    expect(banner({ status: "PAID", booking_mode: "AVAILABLE_NOW", scheduled_at: null })).toMatchObject({ title: "Pekerja segera berangkat", escrow: true })
  })

  it("tautan Cari jasa lain dan Pesan ulang hanya ke halaman, tanpa membuat order", () => {
    expect(banner({ status: "REJECTED" })?.link).toEqual({ href: "/cari", label: "Cari jasa lain" })
    expect(banner({ status: "EXPIRED" })?.link?.href).toBe("/listing/40000000-0000-4000-8000-000000000001")
    expect(banner({ status: "PAYMENT_EXPIRED" })?.link?.label).toBe("Pesan ulang")
  })

  it("pembatal disebut, dan pengembalian dana kalau sudah dibayar", () => {
    expect(banner({ status: "CANCELLED", cancelled_by: "CLIENT", paid_at: null })?.body).toBe("Kamu membatalkan pesanan ini.")
    expect(banner({ status: "CANCELLED", cancelled_by: "PROVIDER", paid_at: at(-60) })?.body).toBe(
      "Penyedia membatalkan pesanan ini. Pengembalian dana sedang diproses.",
    )
    expect(banner({ status: "CANCELLED", cancelled_by: "SYSTEM", paid_at: null })?.body).toBe("Sistem membatalkan pesanan ini.")
  })

  it("usulan D298: nominal dan status refund dari OrderDto (D290)", () => {
    const refund = { amount: 80_000, status: "PROCESSING" as const }
    expect(banner({ status: "CANCELLED", cancelled_by: "PROVIDER", paid_at: at(-60), refund })).toMatchObject({
      body: "Penyedia membatalkan pesanan ini. Dana dikembalikan kepadamu.",
      refund,
    })
    expect(banner({ status: "REFUNDED", refund: { amount: 80_000, status: "COMPLETED" } })).toMatchObject({
      title: "Dana dikembalikan",
      refund: { amount: 80_000, status: "COMPLETED" },
    })
    expect(banner({ status: "REFUNDED" })?.refund).toBeUndefined()
    // Putusan sebagian berakhir SETTLED dengan refund.
    expect(banner({ status: "SETTLED", refund: { amount: 30_000, status: "REQUESTED" } })).toMatchObject({
      body: "Komplain sudah diputus. Sebagian dana dikembalikan kepadamu.",
      refund: { amount: 30_000, status: "REQUESTED" },
    })
    expect(banner({ status: "SETTLED" })?.refund).toBeUndefined()
  })

  it("pembayaran telat (D119): penjelasan dan nominal dari late_payment", () => {
    const late_payment = { amount: 80_000, refund_status: "REQUESTED" as const }
    expect(banner({ status: "PAYMENT_EXPIRED", paid_at: null, late_payment })).toMatchObject({
      body: "Pembayaranmu masuk setelah batas waktu, jadi dananya dikembalikan.",
      refund: { amount: 80_000, status: "REQUESTED" },
      link: { label: "Pesan ulang" },
    })
    expect(banner({ status: "CANCELLED", cancelled_by: "CLIENT", paid_at: null, late_payment })).toMatchObject({
      body: "Kamu membatalkan pesanan ini. Pembayaranmu masuk setelah batas waktu, jadi dananya dikembalikan.",
      refund: { amount: 80_000, status: "REQUESTED" },
    })
    expect(banner({ status: "PAYMENT_EXPIRED", paid_at: null })?.refund).toBeUndefined()
  })

  it("kembali dari invoice (D287): menunggu, lalu belum terkonfirmasi, hanya saat ACCEPTED", () => {
    const order = makeOrder({ status: "ACCEPTED", payment_deadline_at: at(30) })
    const viewer = getViewer(order, ME.client)
    expect(getOrderBanner(order, viewer, NOW, { payment: "waiting" })).toMatchObject({ tone: "info", title: "Menunggu konfirmasi pembayaran" })
    expect(getOrderBanner(order, viewer, NOW, { payment: "unconfirmed" })).toMatchObject({
      title: "Pembayaran belum terkonfirmasi",
      body: "Kalau sudah membayar, status akan berubah otomatis.",
    })
    expect(getOrderBanner(order, viewer, NOW)).toMatchObject({ title: "Menunggu pembayaran", escrow: true })
    // Batas bayar lewat: menunggu sistem, bukan menunggu pembayaran.
    const lewat = makeOrder({ status: "ACCEPTED", payment_deadline_at: at(-1) })
    expect(getOrderBanner(lewat, getViewer(lewat, ME.client), NOW, { payment: "waiting" })).toMatchObject({ waiting: true })
    const paid = makeOrder({ status: "PAID" })
    expect(getOrderBanner(paid, getViewer(paid, ME.client), NOW, { payment: "waiting" })?.title).toBe("Terjadwal Kam, 19 Nov 2026, 10.00 WITA")
  })

  it("AWAITING_VERIFICATION tidak lagi menyebut kode menyusul (D288)", () => {
    expect(banner({ status: "AWAITING_VERIFICATION" })).toMatchObject({ title: "Pekerja menandai pekerjaan selesai" })
  })

  it("pemilik punya banner sendiri (usulan D311)", () => {
    expect(banner({ status: "PAID" }, ME.owner)?.title).toBeTruthy()
  })
})

describe("getOrderBanner, penampil pekerja (W5b)", () => {
  const worker = (overrides: Partial<OrderDetail>, me = ME.worker) => {
    const order = makeOrder(overrides)
    return getOrderBanner(order, getWorkerViewer(order, me), NOW)
  }
  const VISIBLE: OrderStatus[] = ["ACCEPTED", "PAID", "ON_THE_WAY", "ARRIVED", "IN_PROGRESS", "AWAITING_VERIFICATION", "COMPLETED", "DISPUTED", "SETTLED", "PAYMENT_EXPIRED", "CANCELLED", "REFUNDED"]

  it("penanggung jawab dan pendamping punya banner di setiap status yang terlihat (Matriks 2, kolom W dan K)", () => {
    for (const status of VISIBLE) {
      for (const me of [ME.worker, ME.crew]) {
        const b = worker({ status }, me)
        expect(b?.title, `${status} ${me.id}`).toBeTruthy()
        expect(b?.body, `${status} ${me.id}`).toBeTruthy()
      }
    }
  })

  it("pekerja tidak pernah melihat hitung mundur bayar atau rincian dana (D300)", () => {
    for (const status of VISIBLE) {
      const b = worker({ status, payment_deadline_at: at(10), settlement_due_at: at(60) })
      expect(b?.countdown, status).toBeUndefined()
      expect(b?.escrow, status).toBeUndefined()
      expect(b?.refund, status).toBeUndefined()
    }
  })

  it("teks kolom K usulan D318", () => {
    expect(worker({ status: "ON_THE_WAY" }, ME.crew)?.title).toBe("Penanggung jawab sedang menuju lokasi")
    expect(worker({ status: "ARRIVED" }, ME.crew)?.title).toBe("Penanggung jawab sudah tiba di lokasi")
    expect(worker({ status: "IN_PROGRESS" }, ME.crew)?.title).toBe("Pekerjaan sedang berlangsung")
    expect(worker({ status: "AWAITING_VERIFICATION" }, ME.crew)?.title).toBe("Menunggu kode verifikasi dari pelanggan")
    expect(worker({ status: "COMPLETED" }, ME.crew)?.title).toBe("Pekerjaan selesai")
  })

  it("DISPUTED sama untuk penanggung jawab dan pendamping: komplain diputus admin, bukan pemilik usaha", () => {
    const w = worker({ status: "DISPUTED" })
    expect(w).toEqual(worker({ status: "DISPUTED" }, ME.crew))
    expect(w?.body).toBe("Pesanan ini sedang dalam komplain.")
  })

  it("penerima tawaran melihat hitung mundur respons dari kolom server", () => {
    const b = worker({ status: "PENDING_ACCEPTANCE", booking_mode: "AVAILABLE_NOW", assigned_worker: null, crew: [], response_deadline_at: at(4) })
    expect(b?.countdown).toEqual({ until: at(4), label: "Sisa waktu respons" })
  })

  it("pemilik yang juga penanggung jawab di area pekerja melihat banner pekerja (usulan D321)", () => {
    const order = makeOrder({ status: "PAID", assigned_worker: { id: IDS.ownerWorker, name: "Pemilik" } })
    expect(getOrderBanner(order, getWorkerViewer(order, ME.owner), NOW)?.body).toContain("Periksa alamat")
    // Di /usaha tetap banner pemilik.
    expect(getOrderBanner(order, getViewer(order, ME.owner), NOW)?.body).not.toContain("Periksa alamat")
  })
})
