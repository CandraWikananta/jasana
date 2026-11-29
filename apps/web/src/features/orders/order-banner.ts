import type { BannerTone } from "@/components/shared/status-banner"
import { DISPUTE_STATUS_META, ORDER_ACTOR_LABEL } from "@/lib/enum-labels"
import { formatTanggalJam } from "@/lib/time"
import type { RefundStatus } from "@/types/api/enums"
import type { OrderDetail } from "@/types/api/order"
import type { Viewer } from "./order-actions"
import { isAwaitingSystem } from "./order-timing"

// Banner status detail pesanan (Matriks Bagian 2, kolom "Ditonjolkan"; usulan D281). Padanan
// getOrderActions untuk teks: satu tempat, murni, diuji, tanpa if-else status di JSX.

export interface OrderBanner {
  tone: BannerTone
  title: string
  body: string
  /** Hitung mundur dari kolom server. Tidak ada kalau batasnya sudah lewat (lihat `waiting`). */
  countdown?: { until: string; label: string }
  /** Batas waktu lewat tapi status belum diubah server: "Menunggu sistem memperbarui status". */
  waiting?: boolean
  escrow?: boolean
  link?: { href: string; label: string }
  /** D290: nominal dan status pengembalian dana, ditampilkan dengan label REFUND_STATUS_META. */
  refund?: { amount: number; status: RefundStatus }
}

/** Kembali dari halaman invoice (usulan D287): menunggu PAID dari server, lalu belum terkonfirmasi setelah 2 menit. */
export type PaymentReturn = "waiting" | "unconfirmed"

export interface OrderBannerContext {
  payment?: PaymentReturn | null
}

/** Teks banner per penampil: client (W3) dan pemilik (W5a). Pekerja menyusul di W5b (null = tanpa banner). */
export function getOrderBanner(order: OrderDetail, viewer: Viewer, now: Date, ctx: OrderBannerContext = {}): OrderBanner | null {
  if (viewer.isClient) return clientBanner(order, now, ctx)
  if (viewer.isOwner) return ownerBanner(order, now)
  // shortcut: penanggung jawab dan pendamping mendapat banner di W5b (area pekerja).
  return null
}

const timedFor = (order: OrderDetail, now: Date) => {
  const waiting = isAwaitingSystem(order, now)
  return (until: string | null, label: string) => (waiting ? { waiting: true } : until ? { countdown: { until, label } } : {})
}

function clientBanner(order: OrderDetail, now: Date, ctx: OrderBannerContext): OrderBanner {
  const waiting = isAwaitingSystem(order, now)
  const timed = timedFor(order, now)
  const name = order.assigned_worker?.name ?? null
  const pesanUlang = { href: `/listing/${order.listing.id}`, label: "Pesan ulang" }

  switch (order.status) {
    case "PENDING_ACCEPTANCE":
      return {
        tone: "warning",
        title: "Menunggu konfirmasi penyedia",
        body: "Kamu baru membayar setelah penyedia menerima pesanan.",
        ...timed(order.response_deadline_at, "Sisa waktu konfirmasi"),
      }
    case "ACCEPTED":
      // Halaman sukses Xendit bukan bukti (aturan web 5): yang ditunggu tetap status dari server.
      if (ctx.payment === "waiting" && !waiting) {
        return { tone: "info", title: "Menunggu konfirmasi pembayaran", body: "Status pesanan berubah otomatis begitu pembayaranmu diterima." }
      }
      if (ctx.payment === "unconfirmed" && !waiting) {
        return { tone: "warning", title: "Pembayaran belum terkonfirmasi", body: "Kalau sudah membayar, status akan berubah otomatis." }
      }
      return {
        tone: "warning",
        title: "Menunggu pembayaran",
        body: name ? `Penyedia sudah menerima pesananmu. Penanggung jawab: ${name}.` : "Penyedia sudah menerima pesananmu.",
        ...timed(order.payment_deadline_at, "Batas bayar"),
        escrow: true,
      }
    case "PAID":
      return order.booking_mode === "SCHEDULED" && order.scheduled_at
        ? { tone: "info", title: `Terjadwal ${formatTanggalJam(order.scheduled_at)}`, body: "Pembayaranmu sudah diterima.", escrow: true }
        : { tone: "info", title: "Pekerja segera berangkat", body: "Pembayaranmu sudah diterima.", escrow: true }
    case "ON_THE_WAY":
      return { tone: "info", title: "Pekerja dalam perjalanan", body: `${name ?? "Pekerja"} sedang menuju lokasimu.` }
    case "ARRIVED":
      return { tone: "info", title: "Pekerja sudah tiba", body: `${name ?? "Pekerja"} sudah sampai di lokasimu.` }
    case "IN_PROGRESS":
      return { tone: "info", title: "Sedang dikerjakan", body: "Pekerjaan sedang berlangsung." }
    case "AWAITING_VERIFICATION":
      // Kode dan peringatannya ada di VerificationCodeDisplay tepat di bawah banner (usulan D288).
      return {
        tone: "warning",
        title: "Pekerja menandai pekerjaan selesai",
        body: "Periksa hasilnya dulu, lalu berikan kode di bawah ke penanggung jawab.",
      }
    case "COMPLETED":
      return {
        tone: "success",
        title: "Pesanan selesai",
        body: "Kalau ada masalah, kamu masih bisa mengajukan komplain sampai batas waktunya.",
        ...timed(order.settlement_due_at, "Batas ajukan komplain"),
      }
    case "SETTLED":
      // Putusan komplain sebagian (RESOLVED_PARTIAL) berakhir di SETTLED dengan refund (usulan D298).
      return order.refund
        ? { tone: "success", title: "Pesanan tuntas", body: "Komplain sudah diputus. Sebagian dana dikembalikan kepadamu.", refund: order.refund }
        : { tone: "success", title: "Pesanan tuntas", body: "Dana sudah diteruskan ke penyedia." }
    case "DISPUTED":
      return {
        tone: "destructive",
        title: "Dalam komplain",
        body: order.dispute ? `Status komplain: ${DISPUTE_STATUS_META[order.dispute.status].label}.` : "Komplainmu sedang ditangani.",
      }
    case "REJECTED":
      return { tone: "neutral", title: "Ditolak penyedia", body: "Penyedia tidak bisa menerima pesanan ini.", link: { href: "/cari", label: "Cari jasa lain" } }
    case "EXPIRED":
      return { tone: "neutral", title: "Penyedia tidak merespons tepat waktu", body: "Pesanan berakhir tanpa konfirmasi.", link: pesanUlang }
    case "PAYMENT_EXPIRED":
      return {
        tone: "neutral",
        title: "Batas pembayaran lewat",
        body: order.late_payment ? LATE_PAYMENT : "Pesanan berakhir karena belum dibayar.",
        link: pesanUlang,
        ...lateRefund(order),
      }
    case "CANCELLED": {
      const by = order.cancelled_by === "CLIENT" ? "Kamu" : order.cancelled_by ? capitalize(ORDER_ACTOR_LABEL[order.cancelled_by]) : null
      const who = by ? `${by} membatalkan pesanan ini.` : "Pesanan ini dibatalkan."
      // Usulan D298: nominal dan status dari `refund` (D290). Pembayaran telat (D119) tidak pernah
      // mengisi paid_at order, jadi penjelasannya dari `late_payment`.
      if (order.late_payment) return { tone: "neutral", title: "Pesanan dibatalkan", body: `${who} ${LATE_PAYMENT}`, ...lateRefund(order) }
      if (!order.paid_at) return { tone: "neutral", title: "Pesanan dibatalkan", body: who }
      return order.refund
        ? { tone: "neutral", title: "Pesanan dibatalkan", body: `${who} Dana dikembalikan kepadamu.`, refund: order.refund }
        : { tone: "neutral", title: "Pesanan dibatalkan", body: `${who} Pengembalian dana sedang diproses.` }
    }
    case "REFUNDED":
      return {
        tone: "neutral",
        title: "Dana dikembalikan",
        body: "Pembayaranmu untuk pesanan ini dikembalikan.",
        ...(order.refund ? { refund: order.refund } : {}),
      }
  }
}

/**
 * Kolom O Matriks Bagian 2 (usulan D311). Hitung mundur di PENDING_ACCEPTANCE dan ACCEPTED (Matriks 3.1).
 * Uang usaha disebut "dana" dan "saldo" sesuai glosarium DS 9.2.
 */
function ownerBanner(order: OrderDetail, now: Date): OrderBanner {
  const timed = timedFor(order, now)
  const name = order.assigned_worker?.name ?? null
  const pj = name ? ` Penanggung jawab: ${name}.` : ""
  const now_ = order.booking_mode === "AVAILABLE_NOW"

  switch (order.status) {
    case "PENDING_ACCEPTANCE":
      return now_
        ? {
            tone: "warning",
            title: "Tawaran pesanan sekarang",
            body: "Terima dan pilih dari pekerja yang ditawari, atau tolak. Pekerja yang ditawari juga bisa mengambilnya.",
            ...timed(order.response_deadline_at, "Sisa waktu respons"),
          }
        : {
            tone: "warning",
            title: "Pesanan baru menunggu responsmu",
            body: "Terima dan pilih penanggung jawab, atau tolak sebelum waktunya habis.",
            ...timed(order.response_deadline_at, "Sisa waktu respons"),
          }
    case "ACCEPTED":
      return {
        tone: "warning",
        title: "Menunggu pembayaran pelanggan",
        body: `Pekerjaan dimulai setelah pelanggan membayar.${pj}`,
        ...timed(order.payment_deadline_at, "Batas bayar pelanggan"),
      }
    case "PAID":
      return order.booking_mode === "SCHEDULED" && order.scheduled_at
        ? { tone: "info", title: `Terjadwal ${formatTanggalJam(order.scheduled_at)}`, body: `Pelanggan sudah membayar.${pj}` }
        : { tone: "info", title: "Pekerja segera berangkat", body: `Pelanggan sudah membayar.${pj}` }
    case "ON_THE_WAY":
      return { tone: "info", title: "Pekerja dalam perjalanan", body: `${name ?? "Penanggung jawab"} sedang menuju lokasi pelanggan.` }
    case "ARRIVED":
      return { tone: "info", title: "Pekerja sudah tiba", body: `${name ?? "Penanggung jawab"} sudah sampai di lokasi pelanggan.` }
    case "IN_PROGRESS":
      return { tone: "info", title: "Sedang dikerjakan", body: "Pekerjaan sedang berlangsung." }
    case "AWAITING_VERIFICATION":
      // Kode tidak pernah ditampilkan ke pemilik (D60, Matriks 2.7).
      return { tone: "warning", title: "Menunggu kode dari pelanggan", body: "Penanggung jawab memasukkan kode verifikasi yang diberikan pelanggan." }
    case "COMPLETED":
      return {
        tone: "success",
        title: "Pesanan selesai",
        body: order.settlement_due_at
          ? `Dana ditahan sampai ${formatTanggalJam(order.settlement_due_at)}, lalu masuk saldo usaha.`
          : "Dana ditahan sampai masa komplain berakhir, lalu masuk saldo usaha.",
      }
    case "SETTLED":
      return {
        tone: "success",
        title: "Dana sudah masuk saldo",
        body: order.refund ? "Komplain sudah diputus. Sebagian dana dikembalikan ke pelanggan, sisanya masuk saldo usaha." : "Pendapatan pesanan ini sudah masuk saldo usaha.",
        link: { href: "/usaha/saldo", label: "Lihat saldo" },
      }
    case "DISPUTED":
      return {
        tone: "destructive",
        title: "Dalam komplain",
        body: order.dispute ? `Status komplain: ${DISPUTE_STATUS_META[order.dispute.status].label}.` : "Komplain sedang ditangani admin.",
      }
    case "REJECTED":
      return { tone: "neutral", title: "Kamu menolak pesanan ini", body: "Pelanggan sudah diberi tahu." }
    case "EXPIRED":
      return {
        tone: "neutral",
        title: "Kedaluwarsa tanpa respons",
        body: now_ ? "Tawaran tidak diambil sebelum waktunya habis." : "Pesanan tidak direspons sebelum batas waktunya.",
      }
    case "PAYMENT_EXPIRED":
      return { tone: "neutral", title: "Pelanggan tidak membayar", body: "Pesanan berakhir karena batas pembayaran lewat." }
    case "CANCELLED": {
      const by =
        order.cancelled_by === "PROVIDER" ? "Kamu" : order.cancelled_by ? capitalize(ORDER_ACTOR_LABEL[order.cancelled_by]) : null
      const who = by ? `${by} membatalkan pesanan ini.` : "Pesanan ini dibatalkan."
      return { tone: "neutral", title: "Pesanan dibatalkan", body: order.paid_at ? `${who} Dana dikembalikan ke pelanggan.` : who }
    }
    case "REFUNDED":
      return { tone: "neutral", title: "Dana dikembalikan ke pelanggan", body: "Pembayaran pesanan ini dikembalikan ke pelanggan." }
  }
}

/** Matriks 2.10 (D119): pembayaran yang masuk setelah batas tercatat tanpa menghidupkan order, lalu direfund sistem. */
const LATE_PAYMENT = "Pembayaranmu masuk setelah batas waktu, jadi dananya dikembalikan."
const lateRefund = (order: OrderDetail) =>
  order.late_payment ? { refund: { amount: order.late_payment.amount, status: order.late_payment.refund_status } } : {}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
