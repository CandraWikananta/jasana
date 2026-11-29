import type { OrderStatus } from "@jasana/shared"

// Tab daftar pesanan pelanggan (PRD Frontend 4.2, usulan D280). Setiap status masuk tepat satu tab;
// `GET /orders?status=A,B` menyaring di server, jadi paginasi tetap benar per tab.

export type OrderTab = "berjalan" | "selesai" | "dibatalkan"

export const ORDER_TABS: { value: OrderTab; label: string; statuses: OrderStatus[]; empty: string }[] = [
  {
    value: "berjalan",
    label: "Berjalan",
    // DISPUTED di sini: masih menunggu putusan dan pelanggan masih bisa menambah bukti.
    statuses: ["PENDING_ACCEPTANCE", "ACCEPTED", "PAID", "ON_THE_WAY", "ARRIVED", "IN_PROGRESS", "AWAITING_VERIFICATION", "DISPUTED"],
    empty: "Belum ada pesanan berjalan",
  },
  { value: "selesai", label: "Selesai", statuses: ["COMPLETED", "SETTLED"], empty: "Belum ada pesanan selesai" },
  {
    value: "dibatalkan",
    label: "Dibatalkan",
    statuses: ["REJECTED", "EXPIRED", "PAYMENT_EXPIRED", "CANCELLED", "REFUNDED"],
    empty: "Tidak ada pesanan yang dibatalkan",
  },
]

export const DEFAULT_ORDER_TAB: OrderTab = "berjalan"

export function parseOrderTab(value: string | null): OrderTab {
  return ORDER_TABS.some((t) => t.value === value) ? (value as OrderTab) : DEFAULT_ORDER_TAB
}

export function statusesOf(tab: OrderTab): OrderStatus[] {
  return ORDER_TABS.find((t) => t.value === tab)!.statuses
}

/** Halaman berikutnya untuk "Muat lebih banyak" (PRD 7.4), atau undefined kalau sudah semua. */
export function nextPage(loaded: number, page: number, total: number | undefined): number | undefined {
  return total !== undefined && loaded < total ? page + 1 : undefined
}
