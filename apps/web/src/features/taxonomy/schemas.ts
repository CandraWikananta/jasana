import { z } from "zod"
import type { FormErrorView } from "@/features/auth/schemas"
import { ApiError } from "@/lib/api-error"
import { getErrorMessage } from "@/lib/error-messages"
import { formatAngka } from "@/lib/format"
import type { SubmitTaxonomyRequestBody } from "@/types/api/admin"
import type { AttributeDataType, AttributeRole } from "@/types/api/catalog"
import type { TaxonomyRequestType } from "@/types/api/enums"

// Batas sama dengan apps/api taxonomy.schema.ts submitRequestSchema.
export const NAME_MAX = 150
export const OPTION_NAME_MAX = 100
export const TEXT_MAX = 2000
const MINUTES_MAX = 10_080
const RUPIAH_MAX = 9_999_999_999

export const REQUEST_TYPES = ["NEW_SUBCATEGORY", "NEW_ATTRIBUTE", "NEW_ATTRIBUTE_OPTION"] as const satisfies readonly TaxonomyRequestType[]
export const BOOKING_SUGGESTIONS = ["SCHEDULED", "AVAILABLE_NOW", "BOTH"] as const
export type BookingSuggestion = (typeof BOOKING_SUGGESTIONS)[number]

/** Nilai `?jenis=` tautan prefill (usulan D368). Kata Indonesia, bukan nilai enum, supaya URL terbaca. */
export const PREFILL_TYPE: Record<string, TaxonomyRequestType> = {
  "jenis-jasa": "NEW_SUBCATEGORY",
  isian: "NEW_ATTRIBUTE",
  pilihan: "NEW_ATTRIBUTE_OPTION",
}
const PREFILL_SLUG = Object.fromEntries(Object.entries(PREFILL_TYPE).map(([slug, type]) => [type, slug])) as Record<
  TaxonomyRequestType,
  string
>

export interface ProposalPrefill {
  request_type: TaxonomyRequestType
  category_id?: string
  subcategory_id?: string
  attribute_key?: string
}

/** Tautan ke formulir usulan yang langsung terbuka dan terisi (editor jasa, PRD Frontend 5.9). */
export function proposalHref(prefill: ProposalPrefill): string {
  const query = new URLSearchParams({
    jenis: PREFILL_SLUG[prefill.request_type],
  })
  if (prefill.category_id) query.set("kategori", prefill.category_id)
  if (prefill.subcategory_id) query.set("sub", prefill.subcategory_id)
  if (prefill.attribute_key) query.set("isian", prefill.attribute_key)
  return `/usaha/usulan?${query.toString()}`
}

/** Kebalikan `proposalHref`. `null` kalau `?jenis=` tidak ada atau tidak dikenal: Sheet tidak dibuka sendiri. */
export function parsePrefill(params: { get(name: string): string | null }): ProposalPrefill | null {
  const type = PREFILL_TYPE[params.get("jenis") ?? ""]
  if (!type) return null
  const text = (name: string) => params.get(name)?.trim() || undefined
  return {
    request_type: type,
    category_id: text("kategori"),
    subcategory_id: type === "NEW_SUBCATEGORY" ? undefined : text("sub"),
    attribute_key: type === "NEW_ATTRIBUTE_OPTION" ? text("isian") : undefined,
  }
}

/**
 * Satu formulir untuk tiga jenis: isian angka disimpan sebagai teks dan pilihan opsional sebagai "" supaya
 * pindah jenis tidak membuang yang sudah diketik. Cabang per jenis diperiksa di superRefine, lalu
 * `toTaxonomyRequestBody` hanya mengirim isian milik jenis terpilih.
 */
const proposalFields = z.object({
  request_type: z.enum(REQUEST_TYPES).or(z.literal("")),
  category_id: z.string(),
  subcategory_id: z.string(),
  attribute_key: z.string(),
  proposed_name: z.string(),
  work_description: z.string(),
  price_factors: z.string(),
  common_questions: z.string(),
  duration_min_minutes: z.string(),
  duration_max_minutes: z.string(),
  booking_mode_suggestion: z.enum(BOOKING_SUGGESTIONS).or(z.literal("")),
  market_price_min: z.string(),
  market_price_max: z.string(),
  proposed_role: z.enum(["SPEC", "OPTION"]).or(z.literal("")),
  proposed_data_type: z.enum(["TEXT", "NUMBER", "BOOLEAN", "SELECT", "MULTISELECT", "DATE"]).or(z.literal("")),
  affects_price: z.enum(["ya", "tidak"]).or(z.literal("")),
  proposed_options: z.string(),
  reason: z.string(),
})

export type ProposalFormValues = z.input<typeof proposalFields>

export const proposalFormSchema = proposalFields.superRefine((v, ctx) => {
  const issue = (path: keyof ProposalFormValues, message: string) => ctx.addIssue({ code: "custom", path: [path], message })
  const max = (path: keyof ProposalFormValues, limit: number, label: string) => {
    if (v[path].trim().length > limit) issue(path, `${label} paling banyak ${formatAngka(limit)} karakter`)
  }
  if (!v.request_type) return issue("request_type", "Pilih jenis usulan")
  const nameMax = v.request_type === "NEW_ATTRIBUTE_OPTION" ? OPTION_NAME_MAX : NAME_MAX
  if (!v.proposed_name.trim()) issue("proposed_name", NAME_REQUIRED[v.request_type])
  max("proposed_name", nameMax, "Nama")
  max("reason", TEXT_MAX, "Alasan")

  if (v.request_type === "NEW_SUBCATEGORY") {
    if (!v.category_id) issue("category_id", "Pilih kategori")
    if (!v.work_description.trim()) issue("work_description", "Ceritakan pekerjaan yang dilakukan")
    max("work_description", TEXT_MAX, "Uraian pekerjaan")
    max("price_factors", TEXT_MAX, "Isian ini")
    max("common_questions", TEXT_MAX, "Isian ini")
    range(v, ctx, "duration_min_minutes", "duration_max_minutes", 1, MINUTES_MAX, "Lama pengerjaan")
    range(v, ctx, "market_price_min", "market_price_max", 0, RUPIAH_MAX, "Harga")
    return
  }
  if (!v.subcategory_id) issue("subcategory_id", v.category_id ? "Pilih sub-kategori" : "Pilih kategori lalu sub-kategori")
  if (v.request_type === "NEW_ATTRIBUTE") {
    if (!v.reason.trim()) issue("reason", "Ceritakan kenapa isian ini dibutuhkan")
    max("proposed_options", TEXT_MAX, "Contoh nilai")
    return
  }
  if (v.subcategory_id && !v.attribute_key) issue("attribute_key", "Pilih isian yang pilihannya kurang")
})

const NAME_REQUIRED: Record<TaxonomyRequestType, string> = {
  NEW_SUBCATEGORY: "Tulis nama jenis jasanya",
  NEW_ATTRIBUTE: "Tulis nama isiannya",
  NEW_ATTRIBUTE_OPTION: "Tulis nilai yang ingin ditambahkan",
}

type RangeKey = "duration_min_minutes" | "duration_max_minutes" | "market_price_min" | "market_price_max"

/** Dua angka opsional: bilangan bulat dalam batas, dan yang terendah tidak melebihi yang tertinggi. */
function range(v: ProposalFormValues, ctx: z.RefinementCtx, low: RangeKey, high: RangeKey, min: number, max: number, label: string) {
  const read = (key: RangeKey) => {
    const text = v[key].trim()
    if (!text) return undefined
    const n = Number(text)
    if (!/^\d+$/.test(text) || n < min || n > max) {
      ctx.addIssue({
        code: "custom",
        path: [key],
        message: `Isi angka bulat ${formatAngka(min)} sampai ${formatAngka(max)}`,
      })
      return null
    }
    return n
  }
  const a = read(low)
  const b = read(high)
  if (typeof a === "number" && typeof b === "number" && a > b) {
    ctx.addIssue({
      code: "custom",
      path: [high],
      message: `${label} tertinggi tidak boleh di bawah yang terendah`,
    })
  }
}

export const EMPTY_PROPOSAL: ProposalFormValues = {
  request_type: "",
  category_id: "",
  subcategory_id: "",
  attribute_key: "",
  proposed_name: "",
  work_description: "",
  price_factors: "",
  common_questions: "",
  duration_min_minutes: "",
  duration_max_minutes: "",
  booking_mode_suggestion: "",
  market_price_min: "",
  market_price_max: "",
  proposed_role: "",
  proposed_data_type: "",
  affects_price: "",
  proposed_options: "",
  reason: "",
}

export function proposalDefaults(prefill: ProposalPrefill | null): ProposalFormValues {
  if (!prefill) return EMPTY_PROPOSAL
  return {
    ...EMPTY_PROPOSAL,
    request_type: prefill.request_type,
    category_id: prefill.category_id ?? "",
    subcategory_id: prefill.subcategory_id ?? "",
    attribute_key: prefill.attribute_key ?? "",
  }
}

const opt = (text: string) => text.trim() || undefined
const num = (text: string) => (text.trim() ? Number(text.trim()) : undefined)
/** Hapus kunci bernilai undefined supaya body hanya memuat yang diisi. */
const compact = <T extends object>(body: T): T => Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) as T

/** Body per jenis. Isian milik jenis lain tidak ikut terkirim walaupun pernah diketik. */
export function toTaxonomyRequestBody(v: ProposalFormValues): SubmitTaxonomyRequestBody {
  const name = v.proposed_name.trim()
  switch (v.request_type) {
    case "NEW_SUBCATEGORY":
      return compact({
        request_type: "NEW_SUBCATEGORY",
        category_id: v.category_id,
        proposed_name: name,
        work_description: v.work_description.trim(),
        price_factors: opt(v.price_factors),
        common_questions: opt(v.common_questions),
        duration_min_minutes: num(v.duration_min_minutes),
        duration_max_minutes: num(v.duration_max_minutes),
        booking_mode_suggestion: v.booking_mode_suggestion || undefined,
        market_price_min: num(v.market_price_min),
        market_price_max: num(v.market_price_max),
        reason: opt(v.reason),
      })
    case "NEW_ATTRIBUTE":
      return compact({
        request_type: "NEW_ATTRIBUTE",
        subcategory_id: v.subcategory_id,
        proposed_name: name,
        reason: v.reason.trim(),
        proposed_role: (v.proposed_role || undefined) as AttributeRole | undefined,
        proposed_data_type: (v.proposed_data_type || undefined) as AttributeDataType | undefined,
        affects_price: v.affects_price ? v.affects_price === "ya" : undefined,
        proposed_options: opt(v.proposed_options),
      })
    case "NEW_ATTRIBUTE_OPTION":
      return compact({
        request_type: "NEW_ATTRIBUTE_OPTION",
        subcategory_id: v.subcategory_id,
        attribute_key: v.attribute_key,
        proposed_name: name,
        reason: opt(v.reason),
      })
    default:
      throw new Error("Jenis usulan belum dipilih")
  }
}

const FIELDS = new Set(Object.keys(EMPTY_PROPOSAL))

/**
 * 422 ke isian. Konteks yang ditolak (kategori, sub-kategori, atau isian sudah tidak aktif, atau nilai sudah
 * ada) diberi kalimat sendiri; sisanya memakai pesan server. 429 dan lainnya ke FormAlert.
 */
export function mapProposalError(error: ApiError): FormErrorView<keyof ProposalFormValues> {
  if (error.code === "VALIDATION_ERROR") {
    const fields: Partial<Record<keyof ProposalFormValues, string>> = {}
    for (const detail of error.details) {
      const key = detail.path.split(".")[0] as keyof ProposalFormValues
      if (!FIELDS.has(key) || fields[key]) continue
      fields[key] = CONTEXT_MESSAGES[key]?.(detail.message) ?? detail.message
    }
    if (Object.keys(fields).length > 0) return { fields, form: null }
  }
  return { fields: {}, form: getErrorMessage(error.code) }
}

const CONTEXT_MESSAGES: Partial<Record<keyof ProposalFormValues, (server: string) => string>> = {
  category_id: () => "Kategori ini sudah tidak tersedia. Pilih kategori lain.",
  subcategory_id: () => "Sub-kategori ini sudah tidak tersedia. Pilih sub-kategori lain.",
  attribute_key: () => "Isian ini sudah tidak tersedia atau tidak punya daftar pilihan. Pilih isian lain.",
  proposed_name: (server) => (server === "Pilihan ini sudah ada" ? "Nilai ini sudah ada di daftar pilihan." : server),
}
