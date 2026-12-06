import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { qk } from "@/lib/query-keys"
import type { MyListingsParams, OwnerListing, SearchListingsParams } from "@/types/api/listing"
import { deleteListing, getMyListing, listMyListings, searchListings } from "./api"

export function useListingSearch(params: SearchListingsParams) {
  return useQuery({ queryKey: qk.listings.search(params), queryFn: () => searchListings(params) })
}

export function useMyListings(params: MyListingsParams) {
  return useQuery({ queryKey: qk.listings.mineList(params), queryFn: () => listMyListings(params) })
}

/** Selalu dimuat ulang saat editor dibuka: admin bisa mengubah isian atau menangguhkan jasa kapan saja. */
export function useMyListing(id: string) {
  return useQuery({ queryKey: qk.listings.mineDetail(id), queryFn: () => getMyListing(id), staleTime: 0 })
}

/**
 * Setelah tulis: detail diisi dari balasan server, lalu seluruh kunci `listings` (daftar milik sendiri,
 * pencarian, detail publik; PRD Frontend 7.3) dan pekerja (daftar jasanya) diambil ulang.
 */
export function useApplyListing() {
  const client = useQueryClient()
  return async (listing: OwnerListing) => {
    client.setQueryData(qk.listings.mineDetail(listing.id), listing)
    await Promise.all([
      client.invalidateQueries({ queryKey: qk.listings.all, predicate: (q) => q.queryKey[3] !== listing.id }),
      client.invalidateQueries({ queryKey: qk.providerWorkers }),
    ])
  }
}

export function useDeleteListing(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => deleteListing(id),
    onSuccess: () => {
      client.removeQueries({ queryKey: qk.listings.mineDetail(id) })
      void client.invalidateQueries({ queryKey: qk.listings.all })
    },
  })
}
