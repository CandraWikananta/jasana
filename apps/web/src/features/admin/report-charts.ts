// Data grafik laporan admin (usulan D415 sampai D417). Fungsi murni, diuji di report-charts.test.ts.
// Total selalu dari `totals` server; di sini hanya dibaca, dibandingkan, dan dibagi untuk persen, tidak
// dijumlah ulang dari baris harian (D346).

import { formatAngka, formatPersen, formatRupiah } from "@/lib/format"
import { formatTanggalPendek } from "@/lib/time"
import type { ProviderReportRow, RevenueFigures, RevenueRow, TransactionFigures, TransactionRow } from "@/types/api/admin"

/**
 * Usulan D416: warna grafik dari token Design System yang sudah ada, tanpa token baru. Satu metrik satu warna di
 * semua grafik. `css` untuk Recharts (atribut SVG), `bar` untuk batang HTML.
 */
export const CHART_TONE = {
  /** Jumlah netral: pesanan masuk. */
  jumlah: { css: "var(--foreground)", bar: "bg-foreground" },
  /** Berhasil: selesai, dana cair ke penyedia. Teal, bukan hijau merek (DS 1.4). */
  berhasil: { css: "var(--success)", bar: "bg-success" },
  /** Pembanding: dibayar, nilai dibayar, pendapatan bersih. */
  pembanding: { css: "var(--info)", bar: "bg-info" },
  /** Berakhir tanpa hasil: batal, dana dikembalikan. */
  akhir: { css: "var(--neutral)", bar: "bg-neutral" },
  /** Sisa yang tidak masuk bagian mana pun (penyesuaian 1 R3). */
  sisa: { css: "var(--muted)", bar: "bg-muted" },
} as const
export type ChartTone = keyof typeof CHART_TONE

/** Seluruh angka `totals` nol: periode tanpa kejadian, grafik diganti keadaan kosong. */
export function isEmptyTotals(totals: Record<string, number>): boolean {
  return Object.values(totals).every((v) => v === 0)
}

/** Hari dengan nilai tertinggi (yang pertama kalau seri), atau null kalau seluruhnya nol. */
export function peakDay<K extends string>(rows: ({ tanggal: string } & Record<K, number>)[], key: K): { tanggal: string; value: number } | null {
  let best: { tanggal: string; value: number } | null = null
  for (const row of rows) if (row[key] > 0 && (best === null || row[key] > best.value)) best = { tanggal: row.tanggal, value: row[key] }
  return best
}

const peakText = (peak: { tanggal: string; value: number } | null, unit: (v: number) => string) =>
  peak ? `Tertinggi ${unit(peak.value)} pada ${formatTanggalPendek(peak.tanggal)}.` : ""

/** Ringkasan teks grafik "Pesanan masuk dan selesai", juga alternatif pembaca layar. */
export function transactionSummary(rows: TransactionRow[], totals: TransactionFigures): string {
  const peak = peakText(peakDay(rows, "order_masuk"), (v) => `${formatAngka(v)} pesanan masuk`)
  return `${peak} Total periode ${formatAngka(totals.order_masuk)} pesanan masuk dan ${formatAngka(totals.order_selesai)} pesanan selesai.`.trim()
}

/** Ringkasan teks grafik "Pendapatan bersih per hari". */
export function revenueSummary(rows: RevenueRow[], totals: RevenueFigures): string {
  const peak = peakText(peakDay(rows, "pendapatan_bersih"), formatRupiah)
  return `${peak} Total periode ${formatRupiah(totals.pendapatan_bersih)} dari ${formatAngka(totals.jumlah_order)} pesanan dana cair.`.trim()
}

export interface BarPart {
  key: string
  label: string
  value: number
  tone: ChartTone
}

/** "Hasil pesanan periode ini": empat kejadian dari total server, nada mengikuti DS 7. */
export function outcomeBars(t: TransactionFigures): BarPart[] {
  return [
    { key: "order_dibayar", label: "Dibayar", value: t.order_dibayar, tone: "pembanding" },
    { key: "order_selesai", label: "Selesai", value: t.order_selesai, tone: "berhasil" },
    { key: "order_batal", label: "Batal", value: t.order_batal, tone: "akhir" },
    { key: "order_direfund", label: "Dana dikembalikan", value: t.order_direfund, tone: "akhir" },
  ]
}

export interface FlowPart extends BarPart {
  /** Bagian dari jumlah seluruh bagian, satu desimal; seluruh bagian selalu menutup 100% lebar batang. */
  persen: number
}

/**
 * "Ke mana nilai transaksi mengalir". Laporan pendapatan hanya memuat order SETTLED, sehingga escrow-nya sudah
 * tuntas dan nilai_transaksi = pendapatan_bersih + dana_dilepas_ke_penyedia + dikembalikan_ke_client (dibuktikan
 * test backend admin-reports.test.ts). Kalau data menyimpang dari identitas itu, selisihnya tampil sebagai
 * bagian keempat "Selisih pencatatan" (bukan "Masih ditahan": dana order SETTLED tidak lagi ditahan), supaya
 * batang tetap 100% dan selisihnya terlihat, bukan disembunyikan. Null kalau tidak ada nilai sama sekali.
 */
export function revenueFlow(t: RevenueFigures): { parts: FlowPart[]; total: number; selisih: number } | null {
  const parts: BarPart[] = [
    { key: "pendapatan_bersih", label: "Pendapatan bersih", value: t.pendapatan_bersih, tone: "pembanding" },
    { key: "dana_dilepas_ke_penyedia", label: "Dana cair ke penyedia", value: t.dana_dilepas_ke_penyedia, tone: "berhasil" },
    { key: "dikembalikan_ke_client", label: "Dikembalikan ke pelanggan", value: t.dikembalikan_ke_client, tone: "akhir" },
  ]
  const selisih = t.nilai_transaksi - parts.reduce((sum, p) => sum + p.value, 0)
  if (selisih !== 0) parts.push({ key: "selisih", label: "Selisih pencatatan", value: Math.abs(selisih), tone: "sisa" })
  const base = parts.reduce((sum, p) => sum + p.value, 0)
  if (t.nilai_transaksi === 0 && base === 0) return null
  return {
    total: t.nilai_transaksi,
    selisih,
    parts: parts.map((p) => ({ ...p, persen: base === 0 ? 0 : Math.round((1000 * p.value) / base) / 10 })),
  }
}

/** Teks satu bagian aliran untuk legenda dan pembaca layar: "Pendapatan bersih Rp150.000 (10%)". */
export const flowLabel = (p: FlowPart) => `${p.label} ${formatRupiah(p.value)} (${formatPersen(p.persen)})`

/** 10 penyedia teratas: server sudah mengurutkan pesanan masuk terbanyak, jadi cukup baris awal halaman 1. */
export function topProviders(rows: ProviderReportRow[], page: number, limit = 10): ProviderReportRow[] {
  if (page !== 1) return []
  return rows.filter((r) => r.order_masuk > 0).slice(0, limit)
}

/** Lebar batang relatif terhadap nilai terbesar, minimal tipis supaya nilai kecil tetap terlihat. */
export function barWidth(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0
  return Math.max(2, Math.round((1000 * value) / max) / 10)
}
