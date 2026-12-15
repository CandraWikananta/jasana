// Bentuk JSON apps/api/src/modules/listings/listings.mapper.ts (tampilan publik).
import type { BookingMode } from "@jasana/shared"
import type { AttributeDataType, PricingMode } from "./catalog"
import type { ListingStatus } from "./enums"
import type { ProviderType } from "./provider"
import type { PublicReview } from "./review"

export type PriceUnit = "PER_JOB" | "PER_HOUR" | "PER_UNIT"
export type SearchSort = "distance" | "price_asc" | "price_desc" | "rating" | "popular"

/** Butir GET /listings. `price` adalah harga "mulai dari", tanpa delta opsi. */
export interface ListingCard {
  id: string
  title: string
  price: number
  price_unit: PriceUnit
  estimated_duration_minutes: number | null
  supports_scheduled: boolean
  supports_available_now: boolean
  rating_average: number
  rating_count: number
  order_count: number
  subcategory: { id: string; name: string }
  /** business_name null untuk INDIVIDUAL tanpa nama usaha; display_name selalu ada (usulan D382). */
  provider: { id: string; display_name: string; business_name: string | null; rating_average: number; rating_count: number }
  primary_photo_url: string | null
  /** Kilometer, bukan meter. Null kalau pencarian tanpa lat/lng (D98). */
  distance_km: number | null
}

/** Query GET /listings (listings.schema.ts searchListingsQuerySchema). */
export interface SearchListingsParams {
  page?: number
  limit?: number
  q?: string
  category_id?: string
  subcategory_id?: string
  /** Jasa satu penyedia, dengan aturan tayang yang sama (D422). */
  provider_id?: string
  lat?: number
  lng?: number
  radius_km?: number
  available_now?: boolean
  booking_mode?: BookingMode
  price_min?: number
  price_max?: number
  sort?: SearchSort
}

export interface ListingPhoto {
  id: string
  file_url: string
  caption: string | null
  display_order: number
  is_primary: boolean
}

export interface Faq {
  id: string
  question: string
  answer: string
  display_order: number
}

/** Opsi berbayar yang dilayani. `option_value` null untuk PER_UNIT. */
export interface OptionPrice {
  attribute_key: string
  label: string
  data_type: AttributeDataType
  pricing_mode: PricingMode
  unit: string | null
  option_value: string | null
  price_delta: number
  duration_minutes: number | null
}

/** GET /listings/:id. */
export interface ListingDetail {
  id: string
  subcategory: { id: string; name: string }
  provider: {
    id: string
    /** Nama usaha, atau nama pemilik untuk INDIVIDUAL tanpa nama usaha (usulan D382). */
    display_name: string
    business_name: string | null
    provider_type: ProviderType
    rating_average: number
    rating_count: number
  }
  title: string
  description: string | null
  price: number
  price_unit: PriceUnit
  estimated_duration_minutes: number | null
  attributes: Record<string, unknown>
  supports_scheduled: boolean
  supports_available_now: boolean
  rating_average: number
  rating_count: number
  order_count: number
  photos: ListingPhoto[]
  faqs: Faq[]
  option_prices: OptionPrice[]
  /** Tiga ulasan tampil terbaru. Daftar lengkap lewat GET /listings/:id/reviews. */
  reviews: PublicReview[]
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// Jasa milik usaha penampil (listings.mapper.ts toListingDto, tampilan owner; D91)
// ---------------------------------------------------------------------------

/** Tampilan owner memuat seluruh baris, termasuk yang tidak ditawarkan dan yang nilainya sudah dinonaktifkan admin. */
export interface OwnerOptionPrice extends OptionPrice {
  is_offered: boolean
}

/** GET /providers/me/listings[/:id] dan balasan setiap tulis jasa. Termasuk DRAFT dan INACTIVE (D91). */
export interface OwnerListing extends Omit<ListingDetail, "reviews" | "option_prices"> {
  status: ListingStatus
  /** D67: admin menambah isian wajib; jasa harus dilengkapi sebelum diubah lagi atau ditayangkan ulang. */
  attributes_need_update: boolean
  /** Hanya pekerja ACTIVE yang dipetakan (D52, D93). */
  workers: { id: string; display_name: string }[]
  option_prices: OwnerOptionPrice[]
}

/** Field yang ditulis pemilik (listings.schema.ts listingFields). Tanpa nominal hasil hitungan (aturan web 2). */
export interface ListingWriteFields {
  title: string
  description: string | null
  price: number
  estimated_duration_minutes: number
  /** Hanya nilai Spesifikasi. PATCH mengganti seluruh objek, tidak digabung. */
  attributes: Record<string, unknown>
  supports_scheduled: boolean
  supports_available_now: boolean
}

export interface CreateListingBody extends ListingWriteFields {
  subcategory_id: string
}

/** PATCH `.strict()`: sub-kategori tidak bisa diganti. Status hanya ACTIVE atau INACTIVE (D94). */
export type UpdateListingBody = Partial<ListingWriteFields> & { status?: "ACTIVE" | "INACTIVE" }

/** Satu baris yang DICENTANG di PUT option-prices; yang tidak dikirim menjadi tidak ditawarkan. */
export interface OptionPriceInput {
  attribute_key: string
  /** null untuk BOOLEAN dan NUMBER (PER_UNIT). */
  option_value: string | null
  price_delta: number
}

export interface MyListingsParams {
  status?: ListingStatus
  page?: number
  limit?: number
}

/** POST /uploads/signed-url (D80): unggah langsung ke Storage, lalu file_url WAJIB dicatat lewat POST photos. */
export interface PhotoUploadUrl {
  upload_url: string
  file_url: string
}

/** Satu butir PUT faqs; seluruh daftar ditulis ulang, urutannya urutan larik. */
export interface FaqInput {
  question: string
  answer: string
}
