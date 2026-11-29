"use client"

import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type Query } from "@tanstack/react-query"
import { getListing } from "@/features/listings/api"
import { listAttributes } from "@/features/catalog/api"
import { qk } from "@/lib/query-keys"
import type { DisputeCategory } from "@/types/api/dispute"
import type { OrderDetail } from "@/types/api/order"
import {
  cancelOrder,
  createReview,
  getDispute,
  openDispute,
  uploadEvidence,
  getOrder,
  getOrderHistory,
  getVerificationCode,
  listMessages,
  listOrders,
  markMessagesRead,
  renewPayment,
  renewVerificationCode,
  sendMessage,
} from "./api"
import { nextPage, statusesOf, type OrderTab } from "./order-list"

const PAGE_SIZE = 20
const MESSAGE_PAGE_SIZE = 20

/** `refetchInterval` dari pemanggil: polling cadangan detail (usulan D285). */
export function useOrder(id: string, refetchInterval?: (query: Query<OrderDetail>) => number | false) {
  return useQuery({ queryKey: qk.orders.detail(id), queryFn: () => getOrder(id), refetchInterval })
}

export function useOrderHistory(id: string) {
  return useQuery({ queryKey: qk.orders.history(id), queryFn: () => getOrderHistory(id) })
}

/** Satu tab daftar pesanan, "Muat lebih banyak" per 20 (PRD Frontend 7.4). */
export function useOrders(tab: OrderTab) {
  return useInfiniteQuery({
    queryKey: qk.orders.list({ as: "client", tab }),
    queryFn: ({ pageParam }) => listOrders({ status: statusesOf(tab), page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last, pages, lastPage) =>
      nextPage(pages.reduce((n, p) => n + p.data.length, 0), lastPage, last.meta?.total),
  })
}

/**
 * Batalkan pesanan. Cache detail baru diisi dari respons server (aturan web 4, tanpa optimistic
 * update). `mutationKey` menandai perubahan milik tab ini supaya tidak memunculkan toast (D284).
 */
export function useCancelOrder(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: qk.orders.action(id),
    mutationFn: () => cancelOrder(id),
    onSuccess: (order) => {
      client.setQueryData(qk.orders.detail(id), order)
      void client.invalidateQueries({ queryKey: qk.orders.history(id) })
      void client.invalidateQueries({ queryKey: qk.orders.lists })
    },
  })
}

/** Bayar: hanya membuka invoice. PAID tetap datang dari server (aturan web 5), jadi cache order tidak disentuh. */
export function useRenewPayment(id: string) {
  return useMutation({ mutationKey: qk.orders.action(id), mutationFn: () => renewPayment(id) })
}

/** Kode verifikasi client. `gcTime` 0: tidak bertahan di cache setelah halaman ditinggal (Matriks 2.7). */
export function useVerificationCode(id: string, enabled: boolean) {
  return useQuery({ queryKey: qk.orders.verification(id), queryFn: () => getVerificationCode(id), enabled, staleTime: 0, gcTime: 0 })
}

export function useRenewVerificationCode(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: qk.orders.action(id),
    mutationFn: () => renewVerificationCode(id),
    onSuccess: (code) => {
      client.setQueryData(qk.orders.verification(id), code)
      // Kolom verification_* di order ikut berubah; useOrderNow menjadwal ulang dari detail yang baru.
      void client.invalidateQueries({ queryKey: qk.orders.detail(id) })
    },
  })
}

/** Pesan dalam order, 20 terbaru per halaman. `order:message` sudah menginvalidasi kunci ini (socket-events.ts). */
export function useOrderMessages(id: string) {
  return useInfiniteQuery({
    queryKey: qk.orders.messages(id),
    queryFn: ({ pageParam }) => listMessages(id, pageParam, MESSAGE_PAGE_SIZE),
    initialPageParam: 1,
    getNextPageParam: (last, pages, lastPage) =>
      nextPage(pages.reduce((n, p) => n + p.data.length, 0), lastPage, last.meta?.total),
  })
}

export function useSendMessage(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (content: string) => sendMessage(id, content),
    onSuccess: () => void client.invalidateQueries({ queryKey: qk.orders.messages(id) }),
  })
}

export function useMarkMessagesRead(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => markMessagesRead(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: qk.orders.messages(id) })
      void client.invalidateQueries({ queryKey: qk.notifications })
    },
  })
}

/** Detail jasa untuk formulir pesan. Selalu dimuat ulang saat dibuka: harga dan opsi bisa berubah. */
export function useListingForOrder(id: string) {
  return useQuery({ queryKey: qk.listings.detail(id), queryFn: async () => (await getListing(id)).data, staleTime: 0 })
}

export function useSubcategoryAttributes(subcategoryId: string | undefined) {
  return useQuery({
    queryKey: qk.attributes(subcategoryId ?? ""),
    queryFn: async () => (await listAttributes(subcategoryId!)).data,
    enabled: subcategoryId !== undefined,
  })
}

/** Hasil aksi yang mengubah order: detail, riwayat, dan daftar diambil ulang dari server (aturan web 4). */
function refreshOrder(client: ReturnType<typeof useQueryClient>, id: string) {
  void client.invalidateQueries({ queryKey: qk.orders.detail(id) })
  void client.invalidateQueries({ queryKey: qk.orders.history(id) })
  void client.invalidateQueries({ queryKey: qk.orders.lists })
}

export function useCreateReview(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: qk.orders.action(id),
    mutationFn: (body: { rating: number; comment?: string }) => createReview(id, body),
    onSuccess: () => refreshOrder(client, id),
  })
}

/** Membuka komplain mengubah order ke DISPUTED (T13 sampai T19). */
export function useOpenDispute(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: qk.orders.action(id),
    mutationFn: (body: { category: DisputeCategory; description: string }) => openDispute(id, body),
    onSuccess: () => refreshOrder(client, id),
  })
}

/** Signed URL bukti berumur 10 menit: dianggap basi setelah 5 menit dan dibuang saat halaman ditinggal. */
export function useDispute(disputeId: string | undefined) {
  return useQuery({
    queryKey: qk.disputes.detail(disputeId ?? ""),
    queryFn: () => getDispute(disputeId!),
    enabled: disputeId !== undefined,
    staleTime: 5 * 60_000,
    // Diperbarui sebelum signed URL kedaluwarsa walaupun tab terus terbuka.
    refetchInterval: 5 * 60_000,
    gcTime: 0,
  })
}

/** Satu berkas per panggilan. Tanpa mutationKey order: unggah bukti tidak mengubah status. */
export function useUploadEvidence() {
  return useMutation({
    mutationFn: ({ disputeId, file }: { disputeId: string; file: File }) => uploadEvidence(disputeId, file),
  })
}
