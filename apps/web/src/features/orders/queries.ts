"use client"

import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type Query } from "@tanstack/react-query"
import { getListing } from "@/features/listings/api"
import { listAttributes } from "@/features/catalog/api"
import { qk } from "@/lib/query-keys"
import type { OrderDetail } from "@/types/api/order"
import { cancelOrder, getOrder, getOrderHistory, listOrders } from "./api"
import { nextPage, statusesOf, type OrderTab } from "./order-list"

const PAGE_SIZE = 20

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
