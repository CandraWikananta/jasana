import { cache } from "react"
import { apiFetch } from "@/lib/api-client"
import type {
  CreateListingBody,
  ListingCard,
  ListingDetail,
  MyListingsParams,
  OptionPriceInput,
  OwnerListing,
  SearchListingsParams,
  UpdateListingBody,
} from "@/types/api/listing"

export function searchListings(params: SearchListingsParams) {
  return apiFetch<ListingCard[]>("/listings", { query: { ...params } })
}

// React.cache: generateMetadata dan halaman detail memakai satu fetch per request.
export const getListing = cache((id: string) => apiFetch<ListingDetail>(`/listings/${encodeURIComponent(id)}`))

// Jasa milik usaha penampil (PRD Frontend 4.2, 5.9; W4b). Setiap tulis membalas jasa lengkap versi owner.
const mine = (id: string, rest = "") => `/providers/me/listings/${encodeURIComponent(id)}${rest}`

export function listMyListings(params: MyListingsParams) {
  return apiFetch<OwnerListing[]>("/providers/me/listings", { query: { ...params } })
}

export async function getMyListing(id: string): Promise<OwnerListing> {
  return (await apiFetch<OwnerListing>(mine(id))).data
}

export async function createListing(body: CreateListingBody): Promise<OwnerListing> {
  return (await apiFetch<OwnerListing>("/providers/me/listings", { method: "POST", body: JSON.stringify(body) })).data
}

export async function updateListing(id: string, body: UpdateListingBody): Promise<OwnerListing> {
  return (await apiFetch<OwnerListing>(mine(id), { method: "PATCH", body: JSON.stringify(body) })).data
}

/** Soft delete. 409 LISTING_HAS_ACTIVE_ORDERS selama ada pesanan berjalan (D105). */
export async function deleteListing(id: string): Promise<void> {
  await apiFetch<{ id: string; deleted_at: string }>(mine(id), { method: "DELETE" })
}

export async function putOptionPrices(id: string, options: OptionPriceInput[]): Promise<OwnerListing> {
  return (await apiFetch<OwnerListing>(mine(id, "/option-prices"), { method: "PUT", body: JSON.stringify({ options }) })).data
}

/** Pemetaan dari sisi jasa (D93): hanya mengganti pemetaan pekerja ACTIVE, centang pelamar tetap. */
export async function putListingWorkers(id: string, workerIds: string[]): Promise<OwnerListing> {
  return (await apiFetch<OwnerListing>(mine(id, "/workers"), { method: "PUT", body: JSON.stringify({ worker_ids: workerIds }) })).data
}
