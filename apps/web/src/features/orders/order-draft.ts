import type { QueryClient } from "@tanstack/react-query"
import { qk } from "@/lib/query-keys"
import type { OrderFormValues } from "./order-form"

// Isian formulir pesan selama pengguna menyimpan alamat dulu (usulan D429). Formulir dibuang saat halamannya
// ditinggalkan (ResetOnLeave), jadi nilainya dititipkan di cache React Query: hanya di memori tab, dan ikut
// terhapus saat keluar akun.

const DRAFT_TTL_MS = 15 * 60_000
/**
 * Jeda sebelum titipan dihapus setelah dibaca. ResetOnLeave bisa memasang ulang formulir tepat setelah halaman
 * tampil (StrictMode), dan pemasangan kedua itu harus mendapat isian yang sama.
 */
const KEEP_AFTER_READ_MS = 1000

export function saveOrderDraft(client: QueryClient, listingId: string, values: OrderFormValues) {
  const key = qk.orderDraft(listingId)
  client.setQueryDefaults(key, { gcTime: DRAFT_TTL_MS })
  client.setQueryData(key, values)
}

export function takeOrderDraft(client: QueryClient, listingId: string): OrderFormValues | undefined {
  const key = qk.orderDraft(listingId)
  const draft = client.getQueryData<OrderFormValues>(key)
  if (draft) {
    setTimeout(() => {
      if (client.getQueryData(key) === draft) client.removeQueries({ queryKey: key, exact: true })
    }, KEEP_AFTER_READ_MS)
  }
  return draft
}
