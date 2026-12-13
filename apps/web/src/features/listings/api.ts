import { cache } from "react"
import { apiFetch, serverInit, type ServerOrigin } from "@/lib/api-client"
import { ApiError } from "@/lib/api-error"
import type {
  CreateListingBody,
  FaqInput,
  ListingCard,
  ListingDetail,
  MyListingsParams,
  OptionPriceInput,
  OwnerListing,
  PhotoUploadUrl,
  SearchListingsParams,
  UpdateListingBody,
} from "@/types/api/listing"
import type { PhotoType } from "./editor/photo-rules"

/** `origin`: visitorHeaders() (butir 0 W9b) atau "shared" untuk cache beranda (usulan D413); client tidak mengisinya. */
export function searchListings(params: SearchListingsParams, origin?: ServerOrigin) {
  return apiFetch<ListingCard[]>("/listings", { query: { ...params }, ...serverInit(origin) })
}

// React.cache: generateMetadata dan halaman detail memakai satu fetch per request. `forwarded` dari
// visitorHeaders() juga di-cache per request, jadi kuncinya tetap sama di kedua pemanggil.
export const getListing = cache((id: string, forwarded?: HeadersInit) =>
  apiFetch<ListingDetail>(`/listings/${encodeURIComponent(id)}`, { headers: forwarded }),
)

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

// Foto (D80, usulan D356, D364): signed URL, PUT ke Storage, lalu WAJIB dicatat lewat POST photos.

/** `content_type` memberi berkas di Storage ekstensi yang cocok, lalu server mencocokkannya saat mencatat (usulan D379). */
export async function createPhotoUploadUrl(contentType: PhotoType): Promise<PhotoUploadUrl> {
  return (await apiFetch<PhotoUploadUrl>("/uploads/signed-url", { method: "POST", body: JSON.stringify({ content_type: contentType }) })).data
}

/**
 * PUT berkas mentah ke signed URL Supabase Storage. Bukan API Express, jadi tidak lewat apiFetch dan tanpa
 * token akun: izinnya ada di token signed URL itu sendiri. `Content-Type` menentukan jenis berkas yang
 * disimpan; bucket menolak jenis selain JPEG, PNG, dan WebP serta berkas di atas 5 MB (D80).
 */
export async function putPhotoToStorage(uploadUrl: string, file: File): Promise<void> {
  let response: Response
  try {
    response = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": file.type, "x-upsert": "false" }, body: file })
  } catch {
    throw new ApiError(0, null)
  }
  if (!response.ok) throw new ApiError(response.status, "STORAGE_UPLOAD_FAILED", [], null, null)
}

export async function addListingPhoto(id: string, fileUrl: string): Promise<OwnerListing> {
  return (await apiFetch<OwnerListing>(mine(id, "/photos"), { method: "POST", body: JSON.stringify({ file_url: fileUrl }) })).data
}

/** Usulan D356: urutan baru seluruh foto; yang pertama menjadi foto utama. */
export async function reorderListingPhotos(id: string, photoIds: string[]): Promise<OwnerListing> {
  return (await apiFetch<OwnerListing>(mine(id, "/photos/order"), { method: "PUT", body: JSON.stringify({ photo_ids: photoIds }) })).data
}

/** Barisnya dihapus, sisanya dinomori ulang dan foto utama pindah ke urutan pertama (usulan D356). */
export async function deleteListingPhoto(id: string, photoId: string): Promise<OwnerListing> {
  return (await apiFetch<OwnerListing>(mine(id, `/photos/${encodeURIComponent(photoId)}`), { method: "DELETE" })).data
}

/** Menulis ulang seluruh FAQ (D78). Batasnya `listing_faq_max_items` (usulan D357), tetap dijaga server. */
export async function putListingFaqs(id: string, faqs: FaqInput[]): Promise<OwnerListing> {
  return (await apiFetch<OwnerListing>(mine(id, "/faqs"), { method: "PUT", body: JSON.stringify({ faqs }) })).data
}
