import { ApiError } from "@/lib/api-client"
import { getAdminErrorMessage } from "@/lib/error-messages"
import { formatAngka, formatRupiah } from "@/lib/format"
import type { SettingDto, SettingKey, SettingsPatch } from "@/types/api/admin"
import { SETTING_META } from "./setting-meta"

/** Isian pengaturan sebagai teks mentah dari `<input>`, supaya isian kosong atau setengah jadi tidak hilang. */
export type SettingDraft = Partial<Record<SettingKey, string>>
export type SettingErrors = Partial<Record<SettingKey, string>>

export interface SettingChange {
  key: SettingKey
  from: number
  to: number
}

/** `10%`, `Rp50.000`, `100 meter`. */
export function formatSettingValue(key: SettingKey, value: number): string {
  const unit = SETTING_META[key].unit
  if (unit === "rupiah") return formatRupiah(value)
  if (unit === "%") return `${formatAngka(value)}%`
  return `${formatAngka(value)} ${unit}`
}

const INTEGER = /^\d+$/

/** Pemeriksaan satu isian terhadap rentang dari server (D198): bilangan bulat, min sampai max. */
export function fieldError(setting: SettingDto, raw: string): string | null {
  const text = raw.trim()
  if (text === "") return "Isi nilainya"
  if (!INTEGER.test(text)) return "Isi bilangan bulat tanpa titik atau koma"
  const value = Number(text)
  if (value < setting.min) return `Paling kecil ${formatSettingValue(setting.key, setting.min)}`
  if (value > setting.max) return `Paling besar ${formatSettingValue(setting.key, setting.max)}`
  return null
}

/** Isian yang berbeda dari nilai server. Isian yang belum sah tetap dihitung berubah, supaya galatnya tampil. */
export function changedKeys(settings: SettingDto[], draft: SettingDraft): SettingKey[] {
  return settings.filter((s) => draft[s.key] !== undefined && draft[s.key]!.trim() !== String(s.value)).map((s) => s.key)
}

const FEE = "withdrawal_admin_fee"
const MIN = "withdrawal_min_amount"

// Penyesuaian 2 R3 (H262): sejak D420 satu dialog mengubah satu parameter, jadi minimum dan biaya admin tidak bisa
// lagi diubah dalam satu PATCH. Galat relasinya menyarankan urutan yang benar.
const FEE_ORDER = "Naikkan minimum pencairan dulu, lalu biaya admin."
const MIN_ORDER = "Turunkan biaya admin dulu, lalu minimum pencairan."
const feeTooHigh = (min: number | null) =>
  `Biaya admin harus di bawah minimum pencairan${min === null ? "" : ` (${formatRupiah(min)})`}. ${FEE_ORDER}`
const minTooLow = (fee: number | null) =>
  `Minimum pencairan harus di atas biaya admin${fee === null ? "" : ` (${formatRupiah(fee)})`}. ${MIN_ORDER}`

/**
 * Seluruh galat isian berubah. Relasi D84 dinilai terhadap nilai SESUDAH perubahan, sama dengan server (D199):
 * biaya admin harus lebih kecil dari minimum pencairan. Galatnya ditaruh di isian yang diubah.
 */
export function validateDraft(settings: SettingDto[], draft: SettingDraft): SettingErrors {
  const byKey = new Map(settings.map((s) => [s.key, s]))
  const errors: SettingErrors = {}
  const changed = changedKeys(settings, draft)
  for (const key of changed) {
    const message = fieldError(byKey.get(key)!, draft[key]!)
    if (message) errors[key] = message
  }
  const fee = byKey.get(FEE)
  const min = byKey.get(MIN)
  if (fee && min && (changed.includes(FEE) || changed.includes(MIN)) && !errors[FEE] && !errors[MIN]) {
    const feeAfter = changed.includes(FEE) ? Number(draft[FEE]) : fee.value
    const minAfter = changed.includes(MIN) ? Number(draft[MIN]) : min.value
    if (feeAfter >= minAfter) {
      if (changed.includes(FEE) && changed.includes(MIN)) errors[FEE] = `Harus lebih kecil dari minimum pencairan (${formatRupiah(minAfter)})`
      else if (changed.includes(FEE)) errors[FEE] = feeTooHigh(minAfter)
      else errors[MIN] = minTooLow(feeAfter)
    }
  }
  return errors
}

/**
 * Pemeriksaan dialog ubah satu parameter (usulan D420): rentang, relasi biaya admin dengan minimum pencairan
 * terhadap nilai tersimpan yang lain, dan nilai yang belum berubah.
 */
export function validateOne(settings: SettingDto[], key: SettingKey, raw: string): string | null {
  const current = settings.find((s) => s.key === key)
  if (!current) return null
  if (raw.trim() === String(current.value)) return "Nilainya masih sama dengan nilai sekarang. Ubah dulu atau tekan Batal."
  return validateDraft(settings, { [key]: raw })[key] ?? null
}

/** Perubahan lama → baru untuk dialog konfirmasi dan body PATCH. Hanya dipanggil setelah validateDraft kosong. */
export function draftChanges(settings: SettingDto[], draft: SettingDraft): SettingChange[] {
  const byKey = new Map(settings.map((s) => [s.key, s]))
  return changedKeys(settings, draft).map((key) => ({ key, from: byKey.get(key)!.value, to: Number(draft[key]) }))
}

export const toPatch = (changes: SettingChange[]): SettingsPatch => Object.fromEntries(changes.map((c) => [c.key, c.to]))

const isSettingKey = (path: string): path is SettingKey => Object.hasOwn(SETTING_META, path)

/**
 * Galat PATCH ke baris (PRD Backend 4.4). Pesan server memuat nama kunci teknis, jadi tidak ditampilkan; yang
 * diambil hanya `path` dan angka batas FAQ dari 409 SETTING_CONFLICTS_WITH_DATA ("Minimal N").
 * `summary` diisi kalau galatnya tidak bisa ditaruh di baris mana pun.
 */
export function serverSettingErrors(err: unknown, draft: SettingDraft, settings: SettingDto[]): { rows: SettingErrors; summary: string | null } {
  if (!(err instanceof ApiError)) return { rows: {}, summary: getAdminErrorMessage(null) }
  const rows: SettingErrors = {}
  for (const detail of err.details) {
    if (!isSettingKey(detail.path) || rows[detail.path]) continue
    if (err.code === "SETTING_CONFLICTS_WITH_DATA" && detail.path === "listing_faq_max_items") {
      const most = /(\d+)/.exec(detail.message)?.[1]
      rows[detail.path] = most
        ? `Tidak bisa di bawah ${formatAngka(Number(most))}, jumlah FAQ aktif terbanyak di satu jasa saat ini`
        : "Nilai ini di bawah jumlah FAQ aktif yang sudah ada"
    } else if (detail.path === FEE || detail.path === MIN) {
      // Satu-satunya relasi antarkunci (D84): pakai kalimat yang sama dengan pemeriksaan di browser.
      // Kalau browser belum melihatnya (nilai lain baru diubah admin lain), pesannya tetap menyarankan urutan.
      rows[detail.path] = validateDraft(settings, draft)[detail.path] ?? (detail.path === FEE ? feeTooHigh(null) : minTooLow(null))
    } else {
      rows[detail.path] = "Nilai ini ditolak server. Periksa rentangnya."
    }
  }
  return { rows, summary: Object.keys(rows).length > 0 ? null : getAdminErrorMessage(err.code) }
}
