import { mapFormError } from "@/features/auth/schemas"
import { ApiError } from "@/lib/api-error"
import { pilihanBulanWita, type BulanWita } from "@/lib/time"
import type { ReportKind } from "./api"

/** Tab laporan di `?laporan=` (DS 10), dipetakan ke endpoint `/admin/reports/*`. Bawaan Transaksi. */
export const REPORT_TABS = [
  { value: "transaksi", kind: "transactions", label: "Transaksi" },
  { value: "pendapatan", kind: "revenue", label: "Pendapatan" },
  { value: "penyedia", kind: "providers", label: "Penyedia" },
  { value: "pekerja", kind: "workers", label: "Pekerja" },
] as const satisfies readonly { value: string; kind: ReportKind; label: string }[]
export type ReportTab = (typeof REPORT_TABS)[number]["value"]

/**
 * Cermin REPORT_MAX_DAYS backend (reports.schema.ts). Konstanta skema, bukan parameter platform_settings, jadi
 * boleh ditulis di sini seperti batas komentar ulasan. Server tetap penentu lewat 422.
 */
export const REPORT_MAX_DAYS = 366

export const CUSTOM = "khusus"

export interface PeriodQuery {
  from: string
  to: string
}

export interface RangeErrors {
  dari?: string
  sampai?: string
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 24 * 60 * 60 * 1000

/** Tanggal kalender sah, termasuk menolak 30 Februari yang digulirkan Date ke Maret. */
function validDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

/** Jumlah hari inklusif, seperti `days` di respons laporan. */
export const daysBetween = (from: string, to: string) => (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS + 1

/** Pemeriksaan rentang khusus yang sama dengan skema backend, supaya admin tidak menunggu 422. Kosong = sah. */
export function rangeErrors(dari: string, sampai: string): RangeErrors {
  const errors: RangeErrors = {}
  if (!dari) errors.dari = "Pilih tanggal awal"
  else if (!validDate(dari)) errors.dari = "Tanggal awal tidak sah"
  if (!sampai) errors.sampai = "Pilih tanggal akhir"
  else if (!validDate(sampai)) errors.sampai = "Tanggal akhir tidak sah"
  if (errors.dari || errors.sampai) return errors
  const days = daysBetween(dari, sampai)
  if (days < 1) errors.sampai = "Tanggal akhir tidak boleh sebelum tanggal awal"
  else if (days > REPORT_MAX_DAYS) errors.sampai = `Rentang paling panjang ${REPORT_MAX_DAYS} hari`
  return errors
}

const RANGE_FIELD = { from: "dari", to: "sampai" } as const

/**
 * H215: 422 laporan dengan `details.path` from/to dikembalikan sebagai galat isian tanggal, bukan galat umum.
 * Kalimat server memakai nama kolom ("to tidak boleh sebelum from"), jadi pesannya ditulis ulang di sini dari
 * jenis galatnya. Selain VALIDATION_ERROR pada from/to = null, tetap ErrorState biasa.
 */
export function serverRangeErrors(error: unknown): RangeErrors | null {
  if (!(error instanceof ApiError) || error.code !== "VALIDATION_ERROR") return null
  const { fields } = mapFormError(error, RANGE_FIELD, (field, message) => {
    if (field === "dari") return "Tanggal awal tidak sah"
    if (/paling panjang/i.test(message)) return `Rentang paling panjang ${REPORT_MAX_DAYS} hari`
    if (/sebelum/i.test(message)) return "Tanggal akhir tidak boleh sebelum tanggal awal"
    return "Tanggal akhir tidak sah"
  })
  return fields.dari || fields.sampai ? fields : null
}

export interface ReportState {
  tab: ReportTab
  kind: ReportKind
  /** Kunci bulan terpilih, atau CUSTOM untuk rentang khusus. */
  pilihan: string
  bulan: BulanWita[]
  dari: string
  sampai: string
  /** null kalau rentang khusus belum sah: laporan tidak diminta. */
  period: PeriodQuery | null
  errors: RangeErrors
  page: number
}

/**
 * Baca `?laporan=&bulan=&dari=&sampai=&halaman=`. `dari` dan `sampai` sekaligus berarti rentang khusus;
 * selain itu bulan dari daftar 12 bulan WITA terakhir, bawaan bulan berjalan. Nilai tak dikenal jatuh ke bawaan.
 */
export function parseReportParams(params: URLSearchParams, now: Date): ReportState {
  const tabEntry = REPORT_TABS.find((t) => t.value === params.get("laporan")) ?? REPORT_TABS[0]
  const bulan = pilihanBulanWita(now)
  const n = Number(params.get("halaman"))
  const page = Number.isInteger(n) && n > 0 ? n : 1
  const base = { tab: tabEntry.value, kind: tabEntry.kind, bulan, page }

  const dari = params.get("dari")
  const sampai = params.get("sampai")
  if (dari !== null || sampai !== null) {
    const errors = rangeErrors(dari ?? "", sampai ?? "")
    const ok = Object.keys(errors).length === 0
    return { ...base, pilihan: CUSTOM, dari: dari ?? "", sampai: sampai ?? "", errors, period: ok ? { from: dari!, to: sampai! } : null }
  }
  const month = bulan.find((b) => b.kunci === params.get("bulan")) ?? bulan[0]!
  return { ...base, pilihan: month.kunci, dari: month.from, sampai: month.to, errors: {}, period: { from: month.from, to: month.to } }
}

/** URL laporan. Bulan berjalan dan tab Transaksi tidak ditulis, supaya /admin/laporan tetap pendek. */
export function reportHref(
  pathname: string,
  next: { tab: ReportTab; page?: number } & ({ bulan: string; currentMonth: string } | { dari: string; sampai: string }),
): string {
  const query = new URLSearchParams()
  if (next.tab !== REPORT_TABS[0].value) query.set("laporan", next.tab)
  if ("bulan" in next) {
    if (next.bulan !== next.currentMonth) query.set("bulan", next.bulan)
  } else {
    query.set("dari", next.dari)
    query.set("sampai", next.sampai)
  }
  if (next.page && next.page > 1) query.set("halaman", String(next.page))
  const qs = query.toString()
  return qs ? `${pathname}?${qs}` : pathname
}
