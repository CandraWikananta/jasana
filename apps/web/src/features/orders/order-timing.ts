import type { OrderStatus } from "@jasana/shared"
import type { RealtimeStatus } from "@/lib/socket"
import type { OrderDetail } from "@/types/api/order"

// Waktu di detail pesanan (usulan D285, Matriks 3.1). Murni dan diberi `now` dari luar.

/** Kolom batas waktu yang mengubah tombol atau banner saat terlewati. */
const BOUNDARY_FIELDS = [
  "response_deadline_at",
  "payment_deadline_at",
  "depart_available_at",
  // Banner D299 muncul tepat saat jadwal lewat (usulan D327).
  "scheduled_at",
  "verification_expires_at",
  "verification_locked_until",
  "settlement_due_at",
  "review_deadline_at",
] as const satisfies readonly (keyof OrderDetail)[]

/** Milidetik sampai batas waktu terdekat yang belum lewat, atau null kalau tidak ada lagi. */
export function msToNextBoundary(order: OrderDetail, now: Date): number | null {
  let next: number | null = null
  for (const field of BOUNDARY_FIELDS) {
    const iso = order[field]
    if (iso === null) continue
    const ms = new Date(iso).getTime() - now.getTime()
    // Batas yang tepat di `now` sudah dianggap lewat oleh getOrderActions untuk tombol, tetapi
    // komplain dan ulasan masih boleh pada detik itu, jadi bangun lagi satu detik sesudahnya.
    const wake = ms >= 0 ? ms + 1000 : null
    if (wake !== null && (next === null || wake < next)) next = wake
  }
  return next
}

/** Status yang sedang menunggu cron server memindahkannya setelah batasnya lewat. */
const SYSTEM_DEADLINE: Partial<Record<OrderStatus, keyof OrderDetail>> = {
  PENDING_ACCEPTANCE: "response_deadline_at",
  ACCEPTED: "payment_deadline_at",
  COMPLETED: "settlement_due_at",
}

/** Batas waktu status ini sudah lewat, tetapi status belum diubah server (Matriks 3.1 aturan 2). */
export function isAwaitingSystem(order: OrderDetail, now: Date): boolean {
  const field = SYSTEM_DEADLINE[order.status]
  const iso = field ? (order[field] as string | null) : null
  return iso !== null && now.getTime() >= new Date(iso).getTime()
}

const TERMINAL = new Set<OrderStatus>(["SETTLED", "REJECTED", "EXPIRED", "PAYMENT_EXPIRED", "CANCELLED", "REFUNDED"])

export const DETAIL_POLL_MS = 15_000
/** PRD Frontend 5.5: menunggu PAID setelah kembali dari halaman invoice. */
export const PAYMENT_POLL_MS = 5_000

/**
 * Polling cadangan detail order: socket putus pada order yang masih hidup (PRD Frontend 8), atau
 * menunggu sistem memperbarui status. Halaman yang tidak sedang dibuka tidak pernah polling.
 */
export function detailPollInterval(
  order: OrderDetail | undefined,
  realtime: RealtimeStatus,
  now: Date,
  active: boolean,
  paymentWaiting = false,
): number | false {
  if (!active || !order) return false
  if (paymentWaiting && order.status === "ACCEPTED") return PAYMENT_POLL_MS
  if (isAwaitingSystem(order, now)) return DETAIL_POLL_MS
  return realtime === "disconnected" && !TERMINAL.has(order.status) ? DETAIL_POLL_MS : false
}
