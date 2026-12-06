import { z } from "zod"
import type { FormErrorView } from "@/features/auth/schemas"
import { specErrors, toSpecDraft, toSpecPayload, type SpecValues } from "@/features/catalog/attribute-values"
import { amountOf, digitsOnly } from "@/features/wallet/withdrawal"
import type { ApiError } from "@/lib/api-error"
import type { Attribute } from "@/types/api/catalog"
import type { CreateListingBody, OwnerListing, UpdateListingBody } from "@/types/api/listing"
import { MAX_PRICE } from "./option-price-rows"

// Formulir Info jasa (PRD Frontend 5.9 bagian 1 sampai 3, usulan D358). Batas mengikuti listings.schema.ts.

export const TITLE_MAX = 150
export const DESCRIPTION_MAX = 5000
/** Penghitung karakter deskripsi baru muncul mendekati batas (pola BIO_COUNTER_FROM W4a). */
export const DESCRIPTION_COUNTER_FROM = 4500
/** D90: satu batas umum untuk semua sub-kategori. */
export const DURATION_MIN = 15
export const DURATION_MAX = 720

export interface InfoFormValues {
  /** Hanya untuk memilih sub-kategori di /usaha/jasa/baru; tidak dikirim. */
  category_id: string
  subcategory_id: string
  title: string
  description: string
  /** Digit saja (pola nominal pencairan W6). */
  price: string
  estimated_duration_minutes: string
  supports_scheduled: boolean
  supports_available_now: boolean
  attributes: SpecValues
}

/**
 * Skema dibentuk ulang dari definisi isian sub-kategori yang sedang dipilih. `validateSpec` false saat
 * Spesifikasi tidak ikut dikirim (usulan D358): nilai lama yang tidak sah tidak menghalangi ubah judul atau harga.
 */
export function infoFormSchema(defs: Attribute[], { validateSpec = true }: { validateSpec?: boolean } = {}) {
  return z
    .object({
      category_id: z.string(),
      subcategory_id: z.string().min(1, "Pilih sub-kategori."),
      title: z
        .string()
        .trim()
        .min(3, "Judul minimal 3 karakter.")
        .max(TITLE_MAX, `Judul maksimal ${TITLE_MAX} karakter.`),
      description: z.string().max(DESCRIPTION_MAX, `Deskripsi maksimal ${DESCRIPTION_MAX.toLocaleString("id-ID")} karakter.`),
      price: z
        .string()
        .refine((v) => digitsOnly(v) !== "" && amountOf(digitsOnly(v)) >= 1, "Isi harga dasar.")
        .refine((v) => amountOf(digitsOnly(v)) <= MAX_PRICE, "Harga dasar terlalu besar."),
      estimated_duration_minutes: z.string().refine((v) => {
        const n = Number(v)
        return v.trim() !== "" && Number.isInteger(n) && n >= DURATION_MIN && n <= DURATION_MAX
      }, `Isi lama pengerjaan ${DURATION_MIN} sampai ${DURATION_MAX} menit.`),
      supports_scheduled: z.boolean(),
      supports_available_now: z.boolean(),
      attributes: z.record(z.union([z.string(), z.array(z.string()), z.boolean()])),
    })
    .superRefine((values, ctx) => {
      // D95: minimal satu mode.
      if (!values.supports_scheduled && !values.supports_available_now) {
        ctx.addIssue({ code: "custom", path: ["supports_scheduled"], message: "Pilih minimal satu cara pesan." })
      }
      if (!validateSpec) return
      for (const [key, message] of Object.entries(specErrors(defs, values.attributes))) {
        ctx.addIssue({ code: "custom", path: ["attributes", key], message })
      }
    })
}

export function emptyInfoValues(): InfoFormValues {
  return {
    category_id: "",
    subcategory_id: "",
    title: "",
    description: "",
    price: "",
    estimated_duration_minutes: "",
    supports_scheduled: true,
    supports_available_now: false,
    attributes: {},
  }
}

export function toInfoFormValues(listing: OwnerListing, defs: Attribute[]): InfoFormValues {
  return {
    category_id: "",
    subcategory_id: listing.subcategory.id,
    title: listing.title,
    description: listing.description ?? "",
    price: String(listing.price),
    // Jasa lama bisa belum punya durasi (kolom nullable, H85): pemilik wajib mengisinya saat menyimpan.
    estimated_duration_minutes: listing.estimated_duration_minutes === null ? "" : String(listing.estimated_duration_minutes),
    supports_scheduled: listing.supports_scheduled,
    supports_available_now: listing.supports_available_now,
    attributes: toSpecDraft(defs, listing.attributes).values,
  }
}

const descriptionOf = (text: string) => (text.trim() === "" ? null : text.trim())

export function toCreateBody(values: InfoFormValues, defs: Attribute[]): CreateListingBody {
  return {
    subcategory_id: values.subcategory_id,
    title: values.title.trim(),
    description: descriptionOf(values.description),
    price: amountOf(digitsOnly(values.price)),
    estimated_duration_minutes: Number(values.estimated_duration_minutes),
    attributes: toSpecPayload(defs, values.attributes),
    supports_scheduled: values.supports_scheduled,
    supports_available_now: values.supports_available_now,
  }
}

/**
 * PATCH hanya berisi yang berubah (pola toProfilePatch W4a). `attributes` hanya dikirim kalau bagian
 * Spesifikasi diubah: server memvalidasi ulang seluruh objek itu, jadi jasa lama yang menyimpan nilai
 * nonaktif tetap bisa mengubah judul atau harga (usulan D358, D359).
 */
export function toUpdatePatch(values: InfoFormValues, listing: OwnerListing, defs: Attribute[], specChanged: boolean): UpdateListingBody {
  const next = toCreateBody(values, defs)
  const patch: UpdateListingBody = {}
  if (next.title !== listing.title) patch.title = next.title
  if (next.description !== (listing.description ?? null)) patch.description = next.description
  if (next.price !== listing.price) patch.price = next.price
  if (next.estimated_duration_minutes !== listing.estimated_duration_minutes) patch.estimated_duration_minutes = next.estimated_duration_minutes
  if (next.supports_scheduled !== listing.supports_scheduled) patch.supports_scheduled = next.supports_scheduled
  if (next.supports_available_now !== listing.supports_available_now) patch.supports_available_now = next.supports_available_now
  if (specChanged) patch.attributes = next.attributes
  return patch
}

/** Path formulir yang bisa ditandai galat dari server. */
export type InfoField =
  | "subcategory_id"
  | "title"
  | "description"
  | "price"
  | "estimated_duration_minutes"
  | "supports_scheduled"
  | `attributes.${string}`

const FIELD_MESSAGES: Record<Exclude<InfoField, `attributes.${string}`>, string> = {
  subcategory_id: "Jenis jasa ini sedang tidak tersedia. Pilih yang lain.",
  title: "Periksa lagi judulnya.",
  description: "Periksa lagi deskripsinya.",
  price: "Periksa lagi harga dasarnya.",
  estimated_duration_minutes: `Isi lama pengerjaan ${DURATION_MIN} sampai ${DURATION_MAX} menit.`,
  supports_scheduled: "Pilih minimal satu cara pesan.",
}

export const OPTIONS_INCOMPLETE = "Ada Pilihan wajib yang belum punya harga. Lengkapi dulu di bagian Pilihan dan harga."

/**
 * 422 VALIDATION_ERROR ke field lewat `details[].path`; 422 ATTRIBUTE_VALIDATION_FAILED ke isian Spesifikasi
 * lewat `attributes.<key>`. Pesan dari frontend, karena pesan server memakai nama kolom.
 */
export function mapInfoFormError(error: ApiError): FormErrorView<InfoField> {
  const fields: Partial<Record<InfoField, string>> = {}
  // Jasa bertanda attributes_need_update: setiap PATCH ikut memeriksa harga Pilihan wajib (D97).
  if (error.code === "ATTRIBUTE_VALIDATION_FAILED" && error.details.some((d) => d.path.startsWith("option_prices."))) {
    return { fields: {}, form: OPTIONS_INCOMPLETE }
  }
  if (error.code === "VALIDATION_ERROR" || error.code === "ATTRIBUTE_VALIDATION_FAILED") {
    for (const { path } of error.details) {
      if (path.startsWith("attributes.")) fields[path as InfoField] ??= "Periksa lagi isian ini."
      else if (path in FIELD_MESSAGES) fields[path as keyof typeof FIELD_MESSAGES] ??= FIELD_MESSAGES[path as keyof typeof FIELD_MESSAGES]
    }
  }
  if (Object.keys(fields).length > 0) return { fields, form: error.code === "ATTRIBUTE_VALIDATION_FAILED" ? error.message : null }
  return { fields: {}, form: error.message }
}
