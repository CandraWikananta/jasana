import type { Attribute } from "@/types/api/catalog"

// Nilai isian Spesifikasi untuk editor jasa (PRD Frontend 6, usulan D359) tanpa React, supaya bisa diuji.
// Server tetap penentu: validasi di sini hanya kenyamanan, mengikuti attribute-rules.ts validateAttributeValue.

/** Bentuk nilai di formulir per tipe: angka dan tanggal tetap teks sampai dikirim. */
export type SpecInput = string | string[] | boolean
export type SpecValues = Record<string, SpecInput>

/** Isian Spesifikasi aktif, urut `display_order`. Yang lain tidak pernah tampil di editor (PRD 6). */
export function specDefs(defs: Attribute[]): Attribute[] {
  return defs.filter((d) => d.attribute_role === "SPEC" && d.is_active).sort((a, b) => a.display_order - b.display_order)
}

const activeValues = (def: Attribute) => new Set((def.options ?? []).filter((o) => o.is_active).map((o) => o.value))

export function emptySpecInput(def: Attribute): SpecInput {
  if (def.data_type === "MULTISELECT") return []
  // Switch mati berarti "Tidak": tetap nilai, jadi isian wajib bertipe ini selalu terisi.
  if (def.data_type === "BOOLEAN") return false
  return ""
}

export interface SpecDraft {
  values: SpecValues
  /** Nilai lama yang sudah dinonaktifkan admin, per key: tampil sebagai catatan dan tidak dikirim lagi. */
  stale: Record<string, string[]>
  /** Key isian yang sudah tidak aktif (D87: tipe tidak bisa diubah, admin membuat isian baru). Dibuang saat disimpan. */
  droppedKeys: string[]
}

/**
 * Nilai tersimpan jasa ke nilai formulir. Server menolak nilai nonaktif dan key yang tidak dikenal di setiap
 * tulis `attributes`, jadi keduanya dipisahkan di sini supaya jasa lama tetap bisa disimpan.
 */
export function toSpecDraft(defs: Attribute[], stored: Record<string, unknown>): SpecDraft {
  const values: SpecValues = {}
  const stale: Record<string, string[]> = {}
  const active = specDefs(defs)
  for (const def of active) {
    const raw = stored[def.attribute_key]
    let value = emptySpecInput(def)
    if (def.data_type === "SELECT" && typeof raw === "string") {
      if (activeValues(def).has(raw)) value = raw
      else stale[def.attribute_key] = [raw]
    } else if (def.data_type === "MULTISELECT" && Array.isArray(raw)) {
      const allowed = activeValues(def)
      const items = raw.map(String)
      value = items.filter((v) => allowed.has(v))
      const gone = items.filter((v) => !allowed.has(v))
      if (gone.length > 0) stale[def.attribute_key] = gone
    } else if (def.data_type === "BOOLEAN" && typeof raw === "boolean") {
      value = raw
    } else if (def.data_type === "NUMBER" && typeof raw === "number" && Number.isFinite(raw)) {
      value = String(raw).replace(".", ",")
    } else if (def.data_type === "DATE" && typeof raw === "string") {
      value = raw.slice(0, 10)
    } else if (def.data_type === "TEXT" && typeof raw === "string") {
      value = raw
    }
    values[def.attribute_key] = value
  }
  const known = new Set(active.map((d) => d.attribute_key))
  const droppedKeys = Object.keys(stored).filter((key) => !known.has(key))
  return { values, stale, droppedKeys }
}

/** "12,5" dan "12.5" sama-sama 12,5. Kosong atau bukan angka menjadi NaN. */
export function parseDecimal(text: string): number {
  const trimmed = text.trim().replace(",", ".")
  return trimmed === "" || !/^-?\d+(\.\d+)?$/.test(trimmed) ? Number.NaN : Number(trimmed)
}

const isBlank = (value: SpecInput | undefined) =>
  value === undefined || (typeof value === "string" && value.trim() === "") || (Array.isArray(value) && value.length === 0)

const validDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`))

/** Pesan galat satu isian, atau null. Batas dari `validation_rule` dan `is_required` definisinya. */
export function specError(def: Attribute, value: SpecInput | undefined): string | null {
  if (isBlank(value)) {
    if (!def.is_required) return null
    if (def.data_type === "SELECT") return "Pilih salah satu."
    if (def.data_type === "MULTISELECT") return "Pilih minimal satu."
    return "Wajib diisi."
  }
  const { min, max, regex } = def.validation_rule ?? {}
  if (def.data_type === "NUMBER" && typeof value === "string") {
    const n = parseDecimal(value)
    if (Number.isNaN(n)) return "Isi dengan angka."
    if (min !== undefined && n < min) return `Minimal ${String(min).replace(".", ",")}.`
    if (max !== undefined && n > max) return `Maksimal ${String(max).replace(".", ",")}.`
  }
  if (def.data_type === "TEXT" && typeof value === "string") {
    const length = value.trim().length
    if (min !== undefined && length < min) return `Minimal ${min} karakter.`
    if (max !== undefined && length > max) return `Maksimal ${max} karakter.`
    if (regex) {
      try {
        if (!new RegExp(regex).test(value.trim())) return "Formatnya belum sesuai."
      } catch {
        // Pola yang tidak bisa dibaca browser diserahkan ke server.
      }
    }
  }
  if (def.data_type === "DATE" && typeof value === "string" && !validDate(value)) return "Pilih tanggal yang benar."
  if ((def.data_type === "SELECT" || def.data_type === "MULTISELECT") && value !== undefined) {
    const allowed = activeValues(def)
    const items = Array.isArray(value) ? value : [value]
    if (items.some((v) => typeof v !== "string" || !allowed.has(v))) return "Pilih dari daftar yang tersedia."
  }
  return null
}

export function specErrors(defs: Attribute[], values: SpecValues): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const def of specDefs(defs)) {
    const message = specError(def, values[def.attribute_key])
    if (message) errors[def.attribute_key] = message
  }
  return errors
}

/**
 * Objek `attributes` untuk POST dan PATCH. Hanya isian aktif yang terisi; nilai nonaktif dan key lama tidak
 * ikut, karena server menolaknya (D67, D87).
 */
export function toSpecPayload(defs: Attribute[], values: SpecValues): Record<string, unknown> {
  const payload: Record<string, unknown> = {}
  for (const def of specDefs(defs)) {
    const value = values[def.attribute_key]
    if (isBlank(value)) continue
    if (def.data_type === "NUMBER" && typeof value === "string") payload[def.attribute_key] = parseDecimal(value)
    else if (typeof value === "string") payload[def.attribute_key] = value.trim()
    else payload[def.attribute_key] = value
  }
  return payload
}
