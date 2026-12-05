import { z } from "zod"
import { mapFormError, type FormErrorView } from "@/features/auth/schemas"
import type { ApiError } from "@/lib/api-error"
import type { Point } from "@/lib/geo"
import type { ApplyProviderInput, ProviderProfile, ProviderProfileInput, ProviderType } from "@/types/api/provider"
import { BUSINESS_DOCUMENT_TYPES } from "./registration"

// Cermin applyProviderSchema dan updateProviderSchema backend (providers.schema.ts) untuk kenyamanan;
// server tetap penentu lewat 422. Satu tambahan yang lebih ketat dari backend (usulan D350): lokasi basis
// dan radius layanan wajib, karena pencarian (D98) dan POST /orders menolak usaha tanpa keduanya.

export const BIO_MAX = 2000
export const BIO_COUNTER_FROM = 1600
const RADIUS_MAX = 999.99

const text = (max: number, name: string) => z.string().trim().max(max, `${name} maksimal ${max} karakter.`)

/** "10", "7,5", atau "12.25": km dengan paling banyak dua desimal (Decimal(5,2) di basis data). */
export function parseRadius(value: string): number | null {
  const match = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(value.trim())
  if (!match) return null
  const km = Number(`${match[1]}.${match[2] ?? "0"}`)
  return km > 0 && km <= RADIUS_MAX ? km : null
}

/** Radius dari server ditampilkan dengan koma desimal ("7,5"), sama dengan yang diketik. */
export const formatRadiusInput = (km: number | null) => (km === null ? "" : String(km).replace(".", ","))

export const businessFormSchema = z
  .object({
    provider_type: z.enum(["INDIVIDUAL", "BUSINESS"], { message: "Pilih tipe usahamu." }),
    business_name: text(150, "Nama usaha"),
    bio: text(BIO_MAX, "Deskripsi"),
    base_address: text(500, "Alamat basis"),
    // boolean eksplisit: tanpa itu tipenya menyempit jadi Point, padahal formulir dimulai dari null.
    point: z.custom<Point | null>().refine((value): boolean => value !== null, "Tentukan lokasi basis usahamu di peta."),
    service_radius_km: z
      .string()
      .trim()
      .min(1, "Isi radius layanan dalam km.")
      .refine((value) => parseRadius(value) !== null, "Radius layanan antara 0,01 dan 999,99 km, paling banyak dua angka desimal."),
  })
  .superRefine((values, ctx) => {
    if (values.provider_type === "BUSINESS" && !values.business_name) {
      ctx.addIssue({ code: "custom", path: ["business_name"], message: "Nama usaha wajib untuk usaha dengan pekerja." })
    }
  })
export type BusinessFormValues = z.infer<typeof businessFormSchema>

type ProfileSource = Pick<
  ProviderProfile,
  "provider_type" | "business_name" | "bio" | "base_address" | "base_latitude" | "base_longitude" | "service_radius_km"
>

export function toBusinessFormValues(provider: ProfileSource | null, type?: ProviderType): BusinessFormValues {
  return {
    provider_type: type ?? provider?.provider_type ?? ("" as ProviderType),
    business_name: provider?.business_name ?? "",
    bio: provider?.bio ?? "",
    base_address: provider?.base_address ?? "",
    point:
      provider && provider.base_latitude !== null && provider.base_longitude !== null
        ? { lat: provider.base_latitude, lng: provider.base_longitude }
        : null,
    service_radius_km: formatRadiusInput(provider?.service_radius_km ?? null),
  }
}

const nullable = (value: string) => value.trim() || null

/** Body POST /providers/apply. Isian kosong dikirim null supaya nilai lama benar-benar terhapus saat apply ulang. */
export function toApplyInput(values: BusinessFormValues, point: Point): ApplyProviderInput {
  return {
    provider_type: values.provider_type,
    business_name: nullable(values.business_name),
    bio: nullable(values.bio),
    base_address: nullable(values.base_address),
    base_latitude: point.lat,
    base_longitude: point.lng,
    service_radius_km: parseRadius(values.service_radius_km)!,
  }
}

/** Body PATCH /providers/me: hanya field yang berubah. Objek kosong berarti tidak ada perubahan. */
export function toProfilePatch(values: BusinessFormValues, point: Point, current: ProfileSource): ProviderProfileInput {
  const patch: ProviderProfileInput = {}
  const fields = ["business_name", "bio", "base_address"] as const
  for (const field of fields) {
    const next = nullable(values[field])
    if (next !== (current[field] ?? null)) patch[field] = next
  }
  if (point.lat !== current.base_latitude || point.lng !== current.base_longitude) {
    patch.base_latitude = point.lat
    patch.base_longitude = point.lng
  }
  const radius = parseRadius(values.service_radius_km)!
  if (radius !== current.service_radius_km) patch.service_radius_km = radius
  return patch
}

/** Perubahan yang memengaruhi siapa yang bisa menemukan dan memesan jasa (D98). */
export const changesServiceArea = (patch: ProviderProfileInput) =>
  patch.base_latitude !== undefined || patch.service_radius_km !== undefined

type BusinessField = keyof BusinessFormValues

const FIELD_MESSAGES: Record<BusinessField, string> = {
  provider_type: "Pilih tipe usahamu.",
  business_name: "Periksa lagi nama usahanya.",
  bio: "Periksa lagi deskripsinya.",
  base_address: "Periksa lagi alamat basisnya.",
  point: "Tentukan lagi lokasi basisnya di peta.",
  service_radius_km: "Radius layanan antara 0,01 dan 999,99 km.",
}

export function mapBusinessFormError(error: ApiError): FormErrorView<BusinessField> {
  return mapFormError<BusinessField>(
    error,
    {
      provider_type: "provider_type",
      business_name: "business_name",
      bio: "bio",
      base_address: "base_address",
      base_latitude: "point",
      base_longitude: "point",
      service_radius_km: "service_radius_km",
    },
    (field) => FIELD_MESSAGES[field],
  )
}

// ---------------------------------------------------------------------------
// Naik tipe (D47)
// ---------------------------------------------------------------------------

export const upgradeFormSchema = z.object({
  business_name: z.string().trim().min(1, "Isi nama usahamu.").max(150, "Nama usaha maksimal 150 karakter."),
  document_type: z.enum(BUSINESS_DOCUMENT_TYPES, { message: "Pilih NPWP atau izin usaha." }),
})
export type UpgradeFormValues = z.infer<typeof upgradeFormSchema>

export function mapUpgradeFormError(error: ApiError): FormErrorView<"business_name"> {
  return mapFormError<"business_name">(error, { business_name: "business_name" }, () => "Periksa lagi nama usahanya.")
}
