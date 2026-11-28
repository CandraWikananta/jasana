"use client"

import { useQuery } from "@tanstack/react-query"
import { getListing } from "@/features/listings/api"
import { listAttributes } from "@/features/catalog/api"
import { qk } from "@/lib/query-keys"
import { getOrder } from "./api"

export function useOrder(id: string) {
  return useQuery({ queryKey: qk.orders.detail(id), queryFn: () => getOrder(id) })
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
