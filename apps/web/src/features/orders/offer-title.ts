import type { OrderDetail } from "@/types/api/order"

// Judul tab "(n) Tawaran baru" (PRD Frontend 5.6, usulan D309): terlihat walaupun tab browser lain
// sedang dibuka. Murni supaya bisa diuji tanpa DOM.

/** Tawaran Sekarang yang masih bisa direspons: PENDING_ACCEPTANCE dan batasnya belum lewat. */
export function openOfferCount(orders: OrderDetail[], now: Date): number {
  return orders.filter(
    (o) =>
      o.status === "PENDING_ACCEPTANCE" &&
      o.booking_mode === "AVAILABLE_NOW" &&
      o.response_deadline_at !== null &&
      new Date(o.response_deadline_at).getTime() > now.getTime(),
  ).length
}

const PREFIX = /^\(\d+\) Tawaran baru · /

/** Judul tanpa awalan tawaran, supaya awalan tidak menumpuk saat dipasang ulang. */
export function stripOfferPrefix(title: string): string {
  return title.replace(PREFIX, "")
}

export function withOfferPrefix(title: string, count: number): string {
  const base = stripOfferPrefix(title)
  return count > 0 ? `(${count}) Tawaran baru · ${base}` : base
}
