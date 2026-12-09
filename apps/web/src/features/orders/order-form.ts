import type { BookingMode } from "@jasana/shared"
import { z } from "zod"
import { mapFormError, type FormErrorView } from "@/features/auth/schemas"
import type { ApiError } from "@/lib/api-error"
import { ORDER_FORM_ERRORS } from "@/lib/error-messages"
import { samePoint, type Point } from "@/lib/geo"
import { formatDurasi } from "@/lib/format"
import { witaToIso } from "@/lib/time"
import type { Attribute } from "@/types/api/catalog"
import type { OptionPrice } from "@/types/api/listing"
import type { LocationSource, PricedLine } from "@/types/api/order"

// Logika formulir pesan (PRD Frontend 5.3, 6) tanpa React, supaya bisa diuji. Angka di sini hanya
// pratinjau berlabel Perkiraan; body POST /orders tidak pernah memuat nominal (aturan web 2).

/** Atribut OPTION yang bisa dipilih di jasa ini, beserta baris harga yang ditawarkan penyedia. */
export interface OfferedOption {
  def: Attribute
  rows: OptionPrice[]
}

export type OptionValue = string | string[] | boolean | number | undefined
export type Selection = Record<string, OptionValue>

/**
 * Atribut OPTION aktif urut `display_order`, hanya nilai yang ditawarkan (`option_prices` publik
 * sudah `is_offered`). Atribut wajib tanpa satu pun nilai ditawarkan membuat jasa tidak bisa
 * dipesan sama sekali, karena server pasti menolaknya.
 */
export function orderableOptions(defs: Attribute[], prices: OptionPrice[]): { options: OfferedOption[]; blocked: boolean } {
  const options: OfferedOption[] = []
  let blocked = false
  for (const def of [...defs].sort((a, b) => a.display_order - b.display_order)) {
    if (def.attribute_role !== "OPTION" || !def.is_active) continue
    const listed = new Set(def.options?.filter((o) => o.is_active).map((o) => o.value))
    const rows = prices.filter(
      (p) =>
        p.attribute_key === def.attribute_key &&
        (def.data_type === "SELECT" || def.data_type === "MULTISELECT" ? listed.has(p.option_value ?? "") : p.option_value === null),
    )
    if (rows.length > 0) options.push({ def, rows })
    else if (def.is_required) blocked = true
  }
  return { options, blocked }
}

/** Nilai awal: jumlah wajib mulai dari batas bawahnya, switch mati, sisanya belum dipilih. */
export function initialSelection(options: OfferedOption[]): Selection {
  const selection: Selection = {}
  for (const { def } of options) {
    if (def.data_type === "NUMBER" && def.is_required) selection[def.attribute_key] = def.validation_rule?.min ?? 1
    if (def.data_type === "BOOLEAN") selection[def.attribute_key] = false
  }
  return selection
}

const isEmpty = (value: OptionValue) => value === undefined || (Array.isArray(value) && value.length === 0)

/** Meniru priceOptions di apps/api order-pricing.ts: bentuk baris sama dengan `price.options` server. */
export function estimateOrderPrice(listingBaseAmount: number, options: OfferedOption[], selection: Selection) {
  const lines: PricedLine[] = []
  for (const { def, rows } of options) {
    const value = selection[def.attribute_key]
    if (isEmpty(value)) continue
    const charge = (optionValue: string | null, quantity: number) => {
      const row = rows.find((r) => r.option_value === optionValue)
      if (!row) return
      lines.push({
        attribute_key: def.attribute_key,
        label: def.label,
        option_value: optionValue,
        quantity,
        unit_delta: row.price_delta,
        amount: row.price_delta * quantity,
      })
    }
    if (def.data_type === "SELECT" && typeof value === "string") charge(value, 1)
    else if (def.data_type === "MULTISELECT" && Array.isArray(value)) value.forEach((item) => charge(item, 1))
    else if (def.data_type === "BOOLEAN" && value === true) charge(null, 1)
    else if (def.data_type === "NUMBER" && typeof value === "number") charge(null, value)
  }
  const optionsAmount = lines.reduce((sum, line) => sum + line.amount, 0)
  return {
    listing_base_amount: listingBaseAmount,
    options: lines,
    options_amount: optionsAmount,
    total_amount: listingBaseAmount + optionsAmount,
  }
}

/** D100: durasi opsi SELECT berdurasi yang dipilih, selain itu durasi listing (D90). */
export function estimateDuration(listingMinutes: number | null, options: OfferedOption[], selection: Selection): number | null {
  for (const { def } of options) {
    const value = selection[def.attribute_key]
    if (def.data_type !== "SELECT" || typeof value !== "string") continue
    const minutes = def.options?.find((o) => o.value === value)?.duration_minutes
    if (minutes) return minutes
  }
  return listingMinutes
}

/**
 * Usulan D394 (H166): judul opsi yang sudah berupa durasi yang sama ("2 Jam" untuk 120 menit) tidak perlu
 * keterangan "Lama pengerjaan 2 jam" lagi di barisnya. Dibandingkan tanpa beda huruf besar dan spasi.
 */
export function repeatsDuration(label: string, minutes: number): boolean {
  const norm = (text: string) => text.toLocaleLowerCase("id").replace(/\s+/g, " ").trim()
  return norm(label) === norm(formatDurasi(minutes))
}

/** Pesan isian di client, hanya untuk kenyamanan. Penentunya tetap server (PRD 6). */
export function optionError(def: Attribute, value: OptionValue): string | null {
  if (isEmpty(value)) {
    if (!def.is_required) return null
    if (def.data_type === "MULTISELECT") return "Pilih minimal satu."
    return def.data_type === "NUMBER" ? "Isi jumlahnya." : "Pilih salah satu."
  }
  if (def.data_type === "NUMBER" && typeof value === "number") {
    const { min, max } = def.validation_rule ?? {}
    if (!Number.isInteger(value)) return "Isi dengan bilangan bulat."
    if (min !== undefined && value < min) return `Minimal ${min}.`
    if (max !== undefined && value > max) return `Maksimal ${max}.`
  }
  return null
}

/** Nilai baris "Lokasi lain" di pilihan alamat. */
export const OTHER_LOCATION = "lain"

export const NOTES_MAX = 1000

export interface OrderFormValues {
  booking_mode: BookingMode
  date: string
  time: string
  /** Id alamat tersimpan, atau OTHER_LOCATION. */
  address_id: string
  service_address: string
  point: Point | null
  /** Titik terakhir dari "Pakai lokasiku"; sama dengan `point` berarti sumbernya GPS. */
  gps: { point: Point; accuracy: number } | null
  service_notes: string
  selected_options: Selection
}

export type OrderFormField = "time" | "address_id" | "service_address" | "point" | "service_notes" | `selected_options.${string}`

const pointSchema = z.object({ lat: z.number(), lng: z.number() })

export function orderFormSchema(options: OfferedOption[], now: () => number = Date.now) {
  return z
    .object({
      booking_mode: z.enum(["SCHEDULED", "AVAILABLE_NOW"]),
      date: z.string(),
      time: z.string(),
      address_id: z.string().min(1, "Pilih lokasi layanan."),
      service_address: z.string(),
      point: pointSchema.nullable(),
      gps: z.object({ point: pointSchema, accuracy: z.number() }).nullable(),
      service_notes: z.string().max(NOTES_MAX, `Catatan maksimal 1.000 karakter.`),
      selected_options: z.record(z.string(), z.unknown()),
    })
    .superRefine((values, ctx) => {
      const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: path.split("."), message })
      if (values.booking_mode === "SCHEDULED") {
        const iso = witaToIso(values.date, values.time)
        if (!iso) issue("time", "Pilih tanggal dan jam kunjungan.")
        else if (Date.parse(iso) <= now()) issue("time", ORDER_FORM_ERRORS.schedulePast)
      }
      if (values.address_id === OTHER_LOCATION) {
        if (!values.point) issue("point", "Tentukan titik lokasi di peta.")
        if (values.service_address.trim() === "") issue("service_address", "Isi alamat lengkapnya.")
        else if (values.service_address.trim().length > 500) issue("service_address", "Alamat maksimal 500 karakter.")
      }
      for (const { def } of options) {
        const message = optionError(def, values.selected_options[def.attribute_key] as OptionValue)
        if (message) issue(`selected_options.${def.attribute_key}`, message)
      }
    })
}

/** Body POST /orders: hanya pilihan. Tidak ada total_amount, platform_fee, atau angka uang lain. */
export function toCreateOrderBody(listingId: string, values: OrderFormValues) {
  const scheduled = values.booking_mode === "SCHEDULED"
  const selected = Object.fromEntries(Object.entries(values.selected_options).filter(([, value]) => !isEmpty(value)))
  const notes = values.service_notes.trim()
  const base = {
    listing_id: listingId,
    booking_mode: values.booking_mode,
    ...(scheduled ? { scheduled_at: witaToIso(values.date, values.time) ?? undefined } : {}),
    ...(notes ? { service_notes: notes } : {}),
    selected_options: selected,
  }
  if (values.address_id !== OTHER_LOCATION) {
    return { ...base, location_source: "SAVED_ADDRESS" as LocationSource, address_id: values.address_id }
  }
  const point = values.point!
  // Titik GPS yang tidak digeser tetap CURRENT_LOCATION; begitu digeser atau diketuk menjadi pin peta.
  const fromGps = values.gps !== null && samePoint(values.gps.point, point)
  return {
    ...base,
    location_source: (fromGps ? "CURRENT_LOCATION" : "MAP_PIN") as LocationSource,
    service_address: values.service_address.trim(),
    service_latitude: point.lat,
    service_longitude: point.lng,
    // Server hanya menerima akurasi untuk CURRENT_LOCATION (chk_order_location_accuracy).
    ...(fromGps ? { location_accuracy_m: Math.min(Math.round(values.gps!.accuracy), 999_999) } : {}),
  }
}

export type CreateOrderBody = ReturnType<typeof toCreateOrderBody>

const PATH_FIELD: Record<string, OrderFormField> = {
  scheduled_at: "time",
  address_id: "address_id",
  service_address: "service_address",
  service_latitude: "point",
  service_longitude: "point",
  service_notes: "service_notes",
}

const FIELD_MESSAGE: Partial<Record<OrderFormField, string>> = {
  time: ORDER_FORM_ERRORS.scheduleTooSoon,
  address_id: ORDER_FORM_ERRORS.addressUnusable,
  service_address: "Isi alamat lengkapnya.",
  point: "Tentukan titik lokasi di peta.",
  service_notes: `Catatan maksimal 1.000 karakter.`,
}

/**
 * PRD Frontend 7.2 untuk POST /orders. Pesan field dari frontend, karena pesan server memakai nama
 * kolom ("scheduled_at minimal 10 menit…"). LISTING_NOT_AVAILABLE dipakai backend untuk beberapa
 * sebab, jadi pesannya dipilih dari sebab di `details` (usulan D385), cadangannya dari mode (usulan D278).
 */
/** Sebab LISTING_NOT_AVAILABLE dari `details[{ path: "reason" }].value` (usulan D385, H164). */
function notAvailableMessage(error: ApiError, mode: BookingMode): string {
  const reason = error.details.find((d) => d.path === "reason")?.value
  switch (reason) {
    case "OUT_OF_RADIUS":
      return ORDER_FORM_ERRORS.outOfRadius
    case "NO_WORKER_AVAILABLE":
      return ORDER_FORM_ERRORS.notAvailableNow
    case "TAXONOMY_INACTIVE":
      return ORDER_FORM_ERRORS.taxonomyInactive
    case "MODE_NOT_SUPPORTED":
      return mode === "AVAILABLE_NOW" ? ORDER_FORM_ERRORS.nowNotSupported : ORDER_FORM_ERRORS.scheduledNotSupported
    case "NO_DURATION":
    case "LISTING_INACTIVE":
      return ORDER_FORM_ERRORS.listingInactive
    default:
      return mode === "AVAILABLE_NOW" ? ORDER_FORM_ERRORS.notAvailableNow : ORDER_FORM_ERRORS.notAvailableScheduled
  }
}

export function mapCreateOrderError(error: ApiError, mode: BookingMode): FormErrorView<OrderFormField> {
  if (error.code === "VALIDATION_ERROR" || error.code === "ATTRIBUTE_VALIDATION_FAILED" || error.code === "OPTION_NOT_OFFERED") {
    const fields: Partial<Record<OrderFormField, string>> = {}
    for (const { path } of error.details) {
      const field = path.startsWith("selected_options.") ? (path as OrderFormField) : PATH_FIELD[path]
      if (!field || fields[field]) continue
      fields[field] = field.startsWith("selected_options.")
        ? error.code === "OPTION_NOT_OFFERED" ? error.message : ORDER_FORM_ERRORS.optionInvalid
        : FIELD_MESSAGE[field]
    }
    if (Object.keys(fields).length > 0) return { fields, form: null }
  }
  if (error.code === "LISTING_NOT_AVAILABLE") return { fields: {}, form: notAvailableMessage(error, mode) }
  if (error.code === "FORBIDDEN_ACTOR") return { fields: {}, form: ORDER_FORM_ERRORS.ownListing }
  if (error.code === "NOT_FOUND") return { fields: {}, form: ORDER_FORM_ERRORS.targetGone }
  // 429 dengan Retry-After, dan sisanya pesan dari peta (5xx, jaringan, kode tak dikenal).
  return mapFormError(error, {}, () => "")
}
