import type { OrderStatus } from "@jasana/shared"

// Tab daftar pesanan (PRD Frontend 4.2, usulan D280). Setiap status masuk tepat satu tab;
// `GET /orders?status=A,B` menyaring di server, jadi paginasi tetap benar per tab.

export interface OrderTabDef {
  value: string
  label: string
  statuses: OrderStatus[]
  empty: string
}

/** Satu daftar pesanan per area: peran `as` di GET /orders dan tab-nya. */
export interface OrderListConfig {
  as: "client" | "provider"
  tabs: readonly OrderTabDef[]
  defaultTab: string
}

const BERJALAN_SETELAH_TERIMA: OrderStatus[] = ["ACCEPTED", "PAID", "ON_THE_WAY", "ARRIVED", "IN_PROGRESS", "AWAITING_VERIFICATION", "DISPUTED"]
const SELESAI: OrderTabDef = { value: "selesai", label: "Selesai", statuses: ["COMPLETED", "SETTLED"], empty: "Belum ada pesanan selesai" }
const DIBATALKAN: OrderTabDef = {
  value: "dibatalkan",
  label: "Dibatalkan",
  statuses: ["REJECTED", "EXPIRED", "PAYMENT_EXPIRED", "CANCELLED", "REFUNDED"],
  empty: "Tidak ada pesanan yang dibatalkan",
}

export const ORDER_TABS = [
  {
    value: "berjalan",
    label: "Berjalan",
    // DISPUTED di sini: masih menunggu putusan dan pelanggan masih bisa menambah bukti.
    statuses: ["PENDING_ACCEPTANCE", ...BERJALAN_SETELAH_TERIMA],
    empty: "Belum ada pesanan berjalan",
  },
  SELESAI,
  DIBATALKAN,
] as const satisfies readonly OrderTabDef[]

export type OrderTab = (typeof ORDER_TABS)[number]["value"]

/** Usulan D305: pesanan yang menunggu respons usaha punya tab sendiri, dan jadi tab bawaan. */
export const PROVIDER_ORDER_TABS = [
  { value: "baru", label: "Baru", statuses: ["PENDING_ACCEPTANCE"], empty: "Tidak ada pesanan baru" },
  { value: "berjalan", label: "Berjalan", statuses: BERJALAN_SETELAH_TERIMA, empty: "Belum ada pesanan berjalan" },
  SELESAI,
  DIBATALKAN,
] as const satisfies readonly OrderTabDef[]

export const CLIENT_ORDER_LIST: OrderListConfig = { as: "client", tabs: ORDER_TABS, defaultTab: "berjalan" }
export const PROVIDER_ORDER_LIST: OrderListConfig = { as: "provider", tabs: PROVIDER_ORDER_TABS, defaultTab: "baru" }

export const DEFAULT_ORDER_TAB: OrderTab = "berjalan"

/** Tab dari URL; nilai asing jatuh ke tab bawaan daftar itu. */
export function parseTab(list: OrderListConfig, value: string | null): string {
  return list.tabs.some((t) => t.value === value) ? (value as string) : list.defaultTab
}

export function tabOf(list: OrderListConfig, value: string): OrderTabDef {
  return list.tabs.find((t) => t.value === value) ?? list.tabs.find((t) => t.value === list.defaultTab)!
}

export function parseOrderTab(value: string | null): OrderTab {
  return parseTab(CLIENT_ORDER_LIST, value) as OrderTab
}

export function statusesOf(tab: OrderTab): OrderStatus[] {
  return tabOf(CLIENT_ORDER_LIST, tab).statuses
}

/**
 * Usulan D312: komisi dan pendapatan bersih hanya untuk order yang masih bisa menghasilkan. Di status tab
 * Dibatalkan angkanya menyesatkan, karena dana tidak pernah atau tidak lagi masuk ke usaha.
 */
export function earnsForProvider(status: OrderStatus): boolean {
  return !DIBATALKAN.statuses.includes(status)
}

/** Halaman berikutnya untuk "Muat lebih banyak" (PRD 7.4), atau undefined kalau sudah semua. */
export function nextPage(loaded: number, page: number, total: number | undefined): number | undefined {
  return total !== undefined && loaded < total ? page + 1 : undefined
}
