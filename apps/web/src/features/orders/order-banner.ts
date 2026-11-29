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

/** Teks banner untuk penampil client. Penampil lain menyusul di W4 dan W5 (null = tanpa banner). */
export function getOrderBanner(order: OrderDetail, viewer: Viewer, now: Date, ctx: OrderBannerContext = {}): OrderBanner | null {
  // shortcut: banner baru untuk client; tambahkan cabang pemilik dan pekerja saat area W4 dan W5 memakai OrderDetail.
  if (!viewer.isClient) return null
  const waiting = isAwaitingSystem(order, now)
  const timed = (until: string | null, label: string) =>
    waiting ? { waiting: true } : until ? { countdown: { until, label } } : {}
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

/** Matriks 2.10 (D119): pembayaran yang masuk setelah batas tercatat tanpa menghidupkan order, lalu direfund sistem. */
const LATE_PAYMENT = "Pembayaranmu masuk setelah batas waktu, jadi dananya dikembalikan."
const lateRefund = (order: OrderDetail) =>
  order.late_payment ? { refund: { amount: order.late_payment.amount, status: order.late_payment.refund_status } } : {}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
