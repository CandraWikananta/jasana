"use client"

import { ChartNoAxesColumn } from "lucide-react"
import { useId } from "react"
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Skeleton } from "@/components/ui/skeleton"
import { formatAngka, formatPersen, formatRupiah, formatRupiahRingkas } from "@/lib/format"
import { formatTanggalKalender, formatTanggalPendek } from "@/lib/time"
import { cn } from "@/lib/utils"
import type { ProviderReportRow, RevenueFigures, RevenueRow, TransactionFigures, TransactionRow } from "@/types/api/admin"
import {
  barWidth,
  CHART_TONE,
  flowLabel,
  isEmptyTotals,
  outcomeBars,
  revenueFlow,
  revenueSummary,
  transactionSummary,
  type BarPart,
  type ChartTone,
} from "../report-charts"

// Grafik laporan admin (usulan D415, D416). Setiap grafik: judul, sumber, ringkasan teks yang juga dibaca
// pembaca layar, keadaan kosong. Tanpa animasi masuk (DS 12): `isAnimationActive={false}` di setiap seri.
// Tabel laporan tetap di bawah grafik sebagai data lengkapnya.

const SOURCE_TRANSACTIONS = "Sumber: laporan transaksi, dihitung pada hari kalender WITA kejadiannya."
const SOURCE_REVENUE = "Sumber: laporan pendapatan, hanya pesanan yang dananya sudah cair, pada hari dana cair."

function ChartFigure({
  title,
  source,
  summary,
  empty,
  children,
}: {
  title: string
  source: string
  summary: string
  /** Teks keadaan kosong; kalau diisi, grafik tidak digambar. */
  empty?: string | null
  children: React.ReactNode
}) {
  const titleId = useId()
  return (
    <figure aria-labelledby={titleId} className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-card p-4 md:p-5">
      <div className="flex flex-col gap-1">
        <h3 id={titleId} className="text-h3 font-semibold">
          {title}
        </h3>
        <p className="text-sm text-muted-foreground">{source}</p>
      </div>
      {empty ? (
        <div className="flex items-center gap-3 rounded-md border border-dashed border-border px-4 py-8 text-sm text-muted-foreground">
          <ChartNoAxesColumn aria-hidden className="size-5 shrink-0" />
          <p>{empty}</p>
        </div>
      ) : (
        <>
          {children}
          <figcaption className="text-sm tabular-nums">{summary}</figcaption>
        </>
      )}
    </figure>
  )
}

/** Kerangka saat laporan dimuat: bentuknya mengikuti dua kartu grafik. */
export function ChartsSkeleton() {
  return (
    <div aria-hidden className="grid gap-4 xl:grid-cols-2">
      {[0, 1].map((i) => (
        <div key={i} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 md:p-5">
          <Skeleton className="h-6 w-56" />
          <Skeleton className="h-56 w-full" />
        </div>
      ))}
    </div>
  )
}

function Swatch({ tone, line = false }: { tone: ChartTone; line?: boolean }) {
  return <span aria-hidden className={cn("shrink-0 rounded-xs", line ? "h-0.5 w-4" : "size-3", CHART_TONE[tone].bar, tone === "sisa" && "border border-input")} />
}

const axis = { tickLine: false, axisLine: false, fontSize: 12 } as const

// ---------------------------------------------------------------------------------------------------------------
// Transaksi
// ---------------------------------------------------------------------------------------------------------------

const TRANSACTION_CONFIG = {
  order_masuk: { label: "Pesanan masuk", color: CHART_TONE.jumlah.css },
  order_selesai: { label: "Selesai", color: CHART_TONE.berhasil.css },
} satisfies ChartConfig

export function TransactionCharts({ rows, totals }: { rows: TransactionRow[]; totals: TransactionFigures }) {
  const empty = isEmptyTotals(totals)
  const bars = outcomeBars(totals)
  const max = Math.max(...bars.map((b) => b.value))
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <ChartFigure
        title="Pesanan masuk dan selesai per hari"
        source={SOURCE_TRANSACTIONS}
        summary={transactionSummary(rows, totals)}
        empty={empty ? "Belum ada pesanan di periode ini." : null}
      >
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <li className="flex items-center gap-2">
            <Swatch tone="jumlah" line />
            Pesanan masuk
          </li>
          <li className="flex items-center gap-2">
            <Swatch tone="berhasil" line />
            Selesai
          </li>
        </ul>
        <ChartContainer config={TRANSACTION_CONFIG} className="h-56 md:h-64">
          <LineChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="tanggal" {...axis} tickFormatter={formatTanggalPendek} minTickGap={24} tickMargin={8} />
            <YAxis {...axis} allowDecimals={false} width={32} tickFormatter={formatAngka} />
            <ChartTooltip
              cursor={{ stroke: "var(--border)" }}
              content={<ChartTooltipContent formatLabel={(label) => formatTanggalKalender(String(label))} formatValue={(v) => formatAngka(v)} />}
            />
            {(Object.keys(TRANSACTION_CONFIG) as (keyof typeof TRANSACTION_CONFIG)[]).map((key) => (
              <Line key={key} dataKey={key} type="linear" stroke={`var(--color-${key})`} strokeWidth={2} dot={false} isAnimationActive={false} />
            ))}
          </LineChart>
        </ChartContainer>
      </ChartFigure>
      <ChartFigure
        title="Hasil pesanan periode ini"
        source={SOURCE_TRANSACTIONS}
        summary={`${bars.map((b) => `${b.label} ${formatAngka(b.value)}`).join(", ")}.`}
        empty={empty ? "Belum ada pesanan di periode ini." : null}
      >
        <BarList parts={bars} max={max} format={formatAngka} />
      </ChartFigure>
    </div>
  )
}

/** Batang mendatar HTML dengan label dan nilai langsung (direct labeling): terbaca tanpa tooltip. */
function BarList({ parts, max, format }: { parts: BarPart[]; max: number; format: (v: number) => string }) {
  return (
    <ul aria-hidden className="flex flex-col gap-3">
      {parts.map((p) => (
        <li key={p.key} className="flex items-center gap-3 text-sm">
          <span className="w-28 shrink-0 break-words sm:w-40">{p.label}</span>
          <span className="flex h-6 flex-1 items-center">
            <span className={cn("h-full rounded-xs", CHART_TONE[p.tone].bar)} style={{ width: `${barWidth(p.value, max)}%` }} />
          </span>
          <span className="w-16 shrink-0 text-right font-medium tabular-nums">{format(p.value)}</span>
        </li>
      ))}
    </ul>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Pendapatan
// ---------------------------------------------------------------------------------------------------------------

const REVENUE_CONFIG = {
  pendapatan_bersih: { label: "Pendapatan bersih", color: CHART_TONE.pembanding.css },
} satisfies ChartConfig

export function RevenueCharts({ rows, totals }: { rows: RevenueRow[]; totals: RevenueFigures }) {
  const empty = isEmptyTotals(totals) ? "Belum ada dana cair di periode ini." : null
  const flow = revenueFlow(totals)
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <ChartFigure title="Pendapatan bersih per hari" source={SOURCE_REVENUE} summary={revenueSummary(rows, totals)} empty={empty}>
        <ChartContainer config={REVENUE_CONFIG} className="h-56 md:h-64">
          <BarChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="tanggal" {...axis} tickFormatter={formatTanggalPendek} minTickGap={24} tickMargin={8} />
            <YAxis {...axis} width={76} tickFormatter={formatRupiahRingkas} />
            <ChartTooltip
              cursor={{ fill: "var(--muted)" }}
              content={<ChartTooltipContent formatLabel={(label) => formatTanggalKalender(String(label))} formatValue={(v) => formatRupiah(v)} />}
            />
            <Bar dataKey="pendapatan_bersih" fill="var(--color-pendapatan_bersih)" radius={[2, 2, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ChartContainer>
      </ChartFigure>
      <ChartFigure
        title="Ke mana nilai transaksi mengalir"
        source={SOURCE_REVENUE}
        summary={flow ? `Nilai transaksi ${formatRupiah(flow.total)}: ${flow.parts.map(flowLabel).join(", ")}.` : ""}
        empty={empty ?? (flow ? null : "Belum ada nilai transaksi di periode ini.")}
      >
        {flow && (
          <div className="flex flex-col gap-4">
            <p className="text-sm">
              Nilai transaksi <span className="font-semibold tabular-nums">{formatRupiah(flow.total)}</span>
            </p>
            {/* Celah 2 px berlatar kartu memisahkan bagian yang bersebelahan (D416). */}
            <div aria-hidden className="flex h-8 w-full gap-0.5 overflow-hidden rounded-sm">
              {flow.parts
                .filter((p) => p.value > 0)
                .map((p) => (
                  <span key={p.key} className={cn("h-full", CHART_TONE[p.tone].bar, p.tone === "sisa" && "border border-input")} style={{ width: `${p.persen}%` }} />
                ))}
            </div>
            <ul aria-hidden className="flex flex-col gap-2 text-sm">
              {flow.parts.map((p) => (
                <li key={p.key} className="flex items-center gap-2">
                  <Swatch tone={p.tone} />
                  <span className="flex-1">{p.label}</span>
                  <span className="font-medium tabular-nums">{formatRupiah(p.value)}</span>
                  <span className="w-14 text-right text-muted-foreground tabular-nums">{formatPersen(p.persen)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </ChartFigure>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Penyedia
// ---------------------------------------------------------------------------------------------------------------

export function ProviderTopChart({ rows }: { rows: ProviderReportRow[] }) {
  if (rows.length === 0) return null
  const parts: BarPart[] = rows.map((r) => ({
    key: r.provider_profile_id,
    label: r.business_name ?? "Usaha tanpa nama",
    value: r.order_masuk,
    tone: "jumlah",
  }))
  const max = Math.max(...parts.map((p) => p.value))
  return (
    <ChartFigure
      title={`${formatAngka(rows.length)} penyedia dengan pesanan masuk terbanyak`}
      source="Sumber: laporan penyedia halaman 1, diurutkan server dari pesanan masuk terbanyak."
      summary={`${parts.map((p) => `${p.label} ${formatAngka(p.value)}`).join(", ")}.`}
    >
      <BarList parts={parts} max={max} format={formatAngka} />
    </ChartFigure>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Sparkline ringkasan /admin (usulan D417)
// ---------------------------------------------------------------------------------------------------------------

/** Garis tren harian tanpa sumbu. Disembunyikan dari pembaca layar; ringkasannya dibawa teks `sr-only` pemanggil. */
export function Sparkline<K extends string>({ rows, dataKey, tone }: { rows: ({ tanggal: string } & Record<K, number>)[]; dataKey: K; tone: ChartTone }) {
  return (
    <div aria-hidden className="h-10 w-full">
      <ChartContainer config={{ [dataKey]: { label: dataKey, color: CHART_TONE[tone].css } }} className="h-10">
        <LineChart data={rows} margin={{ top: 2, right: 2, bottom: 2, left: 2 }} accessibilityLayer={false}>
          <Line dataKey={dataKey} type="linear" stroke={`var(--color-${dataKey})`} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ChartContainer>
    </div>
  )
}
