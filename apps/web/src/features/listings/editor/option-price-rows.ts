import { amountOf, digitsOnly } from "@/features/wallet/withdrawal"
import type { Attribute } from "@/types/api/catalog"
import type { OptionPrice, OptionPriceInput, OwnerOptionPrice } from "@/types/api/listing"

// Harga per Pilihan (PRD Frontend 5.9 bagian 4, usulan D360) tanpa React, supaya bisa diuji. Nominal di sini
// adalah DAFTAR HARGA milik pemilik (`price_delta`, D72), bukan nominal order.

/** Batas atas Decimal(12, 2) backend (listings.schema.ts MAX_PRICE). */
export const MAX_PRICE = 9_999_999_999

export interface PriceRowDraft {
  /** null untuk BOOLEAN dan NUMBER (PER_UNIT). */
  option_value: string | null
  offered: boolean
  /** Digit saja; kosong berarti belum diisi. */
  delta: string
  /** D100: ditetapkan admin di katalog, hanya ditampilkan. */
  duration_minutes: number | null
  /** Nilai yang sudah dinonaktifkan admin: tidak bisa dicentang dan tidak dikirim lagi. */
  inactive: boolean
}

export interface PriceGroupDraft {
  def: Attribute
  rows: PriceRowDraft[]
}

/** Baris tersimpan untuk isian Pilihan yang sudah tidak aktif. Tidak ikut dikirim, jadi tidak ditawarkan lagi. */
export interface RetiredPrice {
  label: string
  option_value: string | null
}

export function optionDefs(defs: Attribute[]): Attribute[] {
  return defs.filter((d) => d.attribute_role === "OPTION" && d.is_active).sort((a, b) => a.display_order - b.display_order)
}

const multiValued = (def: Attribute) => def.data_type === "SELECT" || def.data_type === "MULTISELECT"

/**
 * Satu kelompok per isian Pilihan aktif. SELECT dan MULTISELECT: satu baris per nilai aktif, lalu nilai lama
 * yang masih ditawarkan tapi sudah dinonaktifkan admin. BOOLEAN dan NUMBER: satu baris tanpa nilai.
 */
export function toPriceDraft(defs: Attribute[], stored: OwnerOptionPrice[]): { groups: PriceGroupDraft[]; retired: RetiredPrice[] } {
  const groups: PriceGroupDraft[] = []
  const active = optionDefs(defs)
  for (const def of active) {
    const mine = stored.filter((p) => p.attribute_key === def.attribute_key)
    const find = (value: string | null) => mine.find((p) => p.option_value === value)
    const row = (value: string | null, duration: number | null, inactive: boolean): PriceRowDraft => {
      const saved = find(value)
      return {
        option_value: value,
        offered: !inactive && saved?.is_offered === true,
        delta: saved ? String(saved.price_delta) : "",
        duration_minutes: duration,
        inactive,
      }
    }
    if (multiValued(def)) {
      const listed = (def.options ?? []).filter((o) => o.is_active)
      const rows = listed.map((o) => row(o.value, o.duration_minutes, false))
      const known = new Set(listed.map((o) => o.value))
      for (const p of mine) {
        if (p.option_value !== null && !known.has(p.option_value) && p.is_offered) {
          rows.push({ ...row(p.option_value, p.duration_minutes, true), delta: String(p.price_delta) })
        }
      }
      groups.push({ def, rows })
    } else {
      groups.push({ def, rows: [row(null, null, false)] })
    }
  }
  const activeKeys = new Set(active.map((d) => d.attribute_key))
  const retired = stored
    .filter((p) => p.is_offered && !activeKeys.has(p.attribute_key))
    .map((p) => ({ label: p.label, option_value: p.option_value }))
  return { groups, retired }
}

const sendable = (row: PriceRowDraft) => row.offered && !row.inactive

/** Body PUT option-prices: hanya yang dicentang (server menjadikan sisanya tidak ditawarkan). */
export function toOptionPricesBody(groups: PriceGroupDraft[]): OptionPriceInput[] {
  return groups.flatMap(({ def, rows }) =>
    rows.filter(sendable).map((row) => ({
      attribute_key: def.attribute_key,
      option_value: row.option_value,
      price_delta: amountOf(digitsOnly(row.delta)),
    })),
  )
}

/** Galat per kelompok (kunci `attribute_key`) dan per baris (kunci `attribute_key:nilai`). */
export function priceDraftErrors(groups: PriceGroupDraft[]): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const { def, rows } of groups) {
    for (const row of rows.filter(sendable)) {
      const digits = digitsOnly(row.delta)
      if (digits === "") errors[rowKey(def.attribute_key, row.option_value)] = "Isi harganya. Tulis 0 kalau sudah termasuk harga dasar."
      else if (amountOf(digits) > MAX_PRICE) errors[rowKey(def.attribute_key, row.option_value)] = "Harganya terlalu besar."
    }
    if (def.is_required && !rows.some(sendable)) {
      errors[def.attribute_key] = multiValued(def) ? "Tawarkan minimal satu nilai." : "Isian ini wajib ditawarkan."
    }
  }
  return errors
}

export const rowKey = (attributeKey: string, value: string | null) => `${attributeKey}:${value ?? ""}`

/** Harga draf dalam bentuk `option_prices` publik, untuk pratinjau OptionPicker dan PriceBreakdown (D216). */
export function previewPrices(groups: PriceGroupDraft[]): OptionPrice[] {
  return groups.flatMap(({ def, rows }) =>
    rows
      .filter((row) => sendable(row) && digitsOnly(row.delta) !== "")
      .map((row) => ({
        attribute_key: def.attribute_key,
        label: def.label,
        data_type: def.data_type,
        pricing_mode: def.pricing_mode,
        unit: def.unit,
        option_value: row.option_value,
        price_delta: amountOf(digitsOnly(row.delta)),
        duration_minutes: row.duration_minutes,
      })),
  )
}

/** Sama dengan yang tersimpan? Dibandingkan lewat body yang akan dikirim, jadi urutan centang tidak berpengaruh. */
export function samePrices(a: PriceGroupDraft[], b: PriceGroupDraft[]): boolean {
  const key = (groups: PriceGroupDraft[]) =>
    JSON.stringify(
      toOptionPricesBody(groups)
        .map((p) => `${p.attribute_key}|${p.option_value ?? ""}|${p.price_delta}`)
        .sort(),
    )
  return key(a) === key(b)
}
