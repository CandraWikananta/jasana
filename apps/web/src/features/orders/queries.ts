"use client"

import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type Query } from "@tanstack/react-query"
import { getListing } from "@/features/listings/api"
import { listMyWorkers } from "@/features/providers/api"
import { listAttributes } from "@/features/catalog/api"
import { qk } from "@/lib/query-keys"
import type { DisputeCategory } from "@/types/api/dispute"
import type { OrderDetail } from "@/types/api/order"
import {
  acceptOrder,
  cancelOrder,
  changeAssignment,
  listOrderOffers,
  rejectOrder,
  setCrew,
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
  replyToReview,
} from "./api"
import { nextPage, PROVIDER_ORDER_LIST, tabOf, type OrderListConfig } from "./order-list"

const PAGE_SIZE = 20
const MESSAGE_PAGE_SIZE = 20

/** `refetchInterval` dari pemanggil: polling cadangan detail (usulan D285). */
export function useOrder(id: string, refetchInterval?: (query: Query<OrderDetail>) => number | false) {
  return useQuery({ queryKey: qk.orders.detail(id), queryFn: () => getOrder(id), refetchInterval })
}

export function useOrderHistory(id: string) {
  return useQuery({ queryKey: qk.orders.history(id), queryFn: () => getOrderHistory(id) })
}

/** Satu tab daftar pesanan per area, "Muat lebih banyak" per 20 (PRD Frontend 7.4). */
export function useOrders(list: OrderListConfig, tab: string) {
  return useInfiniteQuery({
    queryKey: qk.orders.list({ as: list.as, tab }),
    queryFn: ({ pageParam }) => listOrders({ as: list.as, status: tabOf(list, tab).statuses, page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last, pages, lastPage) =>
      nextPage(pages.reduce((n, p) => n + p.data.length, 0), lastPage, last.meta?.total),
  })
}

/**
 * Pesanan usaha yang menunggu respons (usulan D307): sumber kartu dashboard, lencana tab Baru, dan judul tab.
 * Kuncinya sama dengan tab Baru di /usaha/pesanan, jadi satu permintaan untuk semuanya. `order:offer`,
 * `order:offer_closed`, dan `order:created` menginvalidasi awalan daftar (socket-events.ts).
 */
export function useProviderPendingOrders(options: { enabled?: boolean; refetchInterval?: number | false } = {}) {
  const list = PROVIDER_ORDER_LIST
  return useInfiniteQuery({
    queryKey: qk.orders.list({ as: list.as, tab: "baru" }),
    queryFn: ({ pageParam }) => listOrders({ as: list.as, status: tabOf(list, "baru").statuses, page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last, pages, lastPage) =>
      nextPage(pages.reduce((n, p) => n + p.data.length, 0), lastPage, last.meta?.total),
    enabled: options.enabled ?? true,
    refetchInterval: options.refetchInterval,
  })
}

/** Penerima tawaran Sekarang (D301). Selalu diambil ulang saat dibuka: penerima bisa menolak kapan saja. */
export function useOrderOffers(id: string, enabled: boolean) {
  return useQuery({ queryKey: qk.orders.offers(id), queryFn: () => listOrderOffers(id), enabled, staleTime: 0 })
}

/** Pekerja ACTIVE usaha sendiri untuk dialog penugasan. Dimuat saat dialog dibuka. */
export function useMyWorkers(enabled: boolean) {
  return useQuery({ queryKey: qk.providerWorkers, queryFn: listMyWorkers, enabled, staleTime: 0 })
}

/**
 * Aksi pemilik yang mengubah order. Cache detail diisi dari respons server (aturan web 4), lalu riwayat
 * dan daftar diambil ulang. `mutationKey` menandai perubahan milik tab ini (D284).
 */
function useOwnerMutation<V>(id: string, fn: (vars: V) => Promise<OrderDetail>) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: qk.orders.action(id),
    mutationFn: fn,
    onSuccess: (order) => {
      client.setQueryData(qk.orders.detail(id), order)
      void client.invalidateQueries({ queryKey: qk.orders.history(id) })
      void client.invalidateQueries({ queryKey: qk.orders.lists })
      void client.invalidateQueries({ queryKey: qk.orders.offers(id) })
    },
  })
}

export const useAcceptOrder = (id: string) =>
  useOwnerMutation(id, (body: { assigned_worker_id?: string; crew_worker_ids?: string[] }) => acceptOrder(id, body))
export const useRejectOrder = (id: string) => useOwnerMutation(id, () => rejectOrder(id))
export const useChangeAssignment = (id: string) => useOwnerMutation(id, (workerId: string) => changeAssignment(id, workerId))
export const useSetCrew = (id: string) => useOwnerMutation(id, (ids: string[]) => setCrew(id, ids))

/**
 * Aksi lapangan penanggung jawab (T8 sampai T16). Cache detail dari respons server (aturan web 4); daftar
 * tugas pekerja ikut diambil ulang. `mutationKey` yang sama menandai perubahan milik tab ini (D284).
 */
export function useFieldAction(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: qk.orders.action(id),
    mutationFn: (run: () => Promise<OrderDetail>) => run(),
    onSuccess: (order) => {
      client.setQueryData(qk.orders.detail(id), order)
      void client.invalidateQueries({ queryKey: qk.orders.history(id) })
      void client.invalidateQueries({ queryKey: qk.worker.orders })
    },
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

/** Balasan pemilik atas ulasan pesanan ini (usulan D400). Detail pesanan diambil ulang supaya balasannya tampil. */
export function useReplyReview(orderId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: qk.orders.action(orderId),
    mutationFn: ({ reviewId, reply }: { reviewId: string; reply: string }) => replyToReview(reviewId, reply),
    onSettled: () => refreshOrder(client, orderId),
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
