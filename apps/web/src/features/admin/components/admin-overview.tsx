"use client"

import { Landmark, MessageSquareWarning, Repeat, Store, Undo2, type LucideIcon } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { LINK_CLASS } from "@/components/shared/link-class"
import { Skeleton } from "@/components/ui/skeleton"
import { formatAngka, formatRupiah } from "@/lib/format"
import { bulanWita, formatTanggalPendek, tanggalWita } from "@/lib/time"
import type { RevenueRow, TransactionRow } from "@/types/api/admin"
import type { AdminQueue } from "../api"
import { useQueueCount, useReport } from "../queries"
import { peakDay, type ChartTone } from "../report-charts"
import { Sparkline } from "./report-charts"

interface Count {
  queue: AdminQueue
  status: string | null
  label: string
  href: string
}

const CARDS: { title: string; icon: LucideIcon; counts: Count[] }[] = [
  {
    title: "Komplain",
    icon: MessageSquareWarning,
    counts: [
      { queue: "disputes", status: "OPEN", label: "baru dibuka", href: "/admin/komplain" },
      { queue: "disputes", status: "UNDER_REVIEW", label: "sedang ditinjau", href: "/admin/komplain?status=UNDER_REVIEW" },
    ],
  },
  {
    title: "Pencairan",
    icon: Landmark,
    counts: [{ queue: "withdrawals", status: "REQUESTED", label: "menunggu persetujuan", href: "/admin/pencairan" }],
  },
  {
    // Usulan D375: Diajukan dan Gagal, dua-duanya menunggu tindakan admin.
    title: "Pengembalian dana",
    icon: Undo2,
    counts: [
      { queue: "refunds", status: "REQUESTED", label: "diajukan", href: "/admin/pengembalian-dana" },
      { queue: "refunds", status: "FAILED", label: "gagal, perlu transfer manual", href: "/admin/pengembalian-dana?status=FAILED" },
    ],
  },
  {
    title: "Pendaftaran penyedia",
    icon: Store,
    counts: [{ queue: "provider-applications", status: "PENDING", label: "menunggu verifikasi", href: "/admin/penyedia" }],
  },
  {
    title: "Perubahan tipe",
    icon: Repeat,
    counts: [{ queue: "type-upgrade-requests", status: null, label: "menunggu keputusan", href: "/admin/perubahan-tipe" }],
  },
]

/** /admin: ringkasan antrean dan laporan singkat bulan berjalan (PRD Frontend 4.2). */
export function AdminOverview() {
  return (
    <div className="flex w-full flex-col gap-6">
      <h1 className="text-h1 font-bold text-balance">Ringkasan</h1>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {CARDS.map((card) => (
          <li key={card.title} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 md:p-5">
            <h2 className="flex items-center gap-2 text-h3 font-semibold">
              <card.icon aria-hidden className="size-5 text-muted-foreground" />
              {card.title}
            </h2>
            <ul className="flex flex-col gap-1">
              {card.counts.map((c) => (
                <li key={c.href}>
                  <QueueCount count={c} />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <MonthSummary />
    </div>
  )
}

function QueueCount({ count }: { count: Count }) {
  const { data, isPending, isError, refetch } = useQueueCount(count.queue, count.status)
  if (isPending) return <Skeleton className="h-11 w-40" aria-label={`Memuat jumlah ${count.label}`} />
  if (isError || data === undefined)
    return (
      <button type="button" className={`${LINK_CLASS} min-h-11 text-sm`} onClick={() => void refetch()}>
        Jumlah gagal dimuat, coba lagi
      </button>
    )
  return (
    <Link
      href={count.href}
      className="group flex min-h-11 items-baseline gap-2 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
    >
      <span className="text-h2 font-bold tabular-nums">{formatAngka(data)}</span>
      <span className="text-sm text-muted-foreground underline-offset-4 group-hover:underline">{count.label}</span>
    </Link>
  )
}

/**
 * Laporan singkat (usulan D baru W7b): empat angka bulan kalender WITA berjalan, dari hari pertama sampai hari
 * ini, diambil dari endpoint laporan yang sama dengan /admin/laporan. Angkanya tidak dihitung ulang di sini.
 * Usulan D417 (R3): tiap angka diberi sparkline harian dari baris laporan yang sama, tanpa request tambahan.
 */
function MonthSummary() {
  const [now] = useState(() => new Date())
  const month = bulanWita(now)
  const period = { from: month.from, to: tanggalWita(now) }
  const transactions = useReport("transactions", period)
  const revenue = useReport("revenue", period)
  const t = transactions.data?.data.totals
  const r = revenue.data?.data.totals
  const tRows = transactions.data?.data.rows as TransactionRow[] | undefined
  const rRows = revenue.data?.data.rows as RevenueRow[] | undefined
  const figures: Figure[] = [
    { label: "Pesanan masuk", value: t && formatAngka(t.order_masuk), query: transactions, trend: tRows && trend(tRows, "order_masuk", "jumlah", formatAngka) },
    { label: "Pesanan selesai", value: t && formatAngka(t.order_selesai), query: transactions, trend: tRows && trend(tRows, "order_selesai", "berhasil", formatAngka) },
    { label: "Nilai dibayar", value: t && formatRupiah(t.nilai_dibayar), query: transactions, trend: tRows && trend(tRows, "nilai_dibayar", "pembanding", formatRupiah) },
    { label: "Pendapatan bersih", value: r && formatRupiah(r.pendapatan_bersih), query: revenue, trend: rRows && trend(rRows, "pendapatan_bersih", "pembanding", formatRupiah) },
  ]

  return (
    <section aria-labelledby="judul-bulan-ini" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="judul-bulan-ini" className="text-h2 font-bold">
          Bulan ini <span className="text-base font-normal text-muted-foreground">{month.label}</span>
        </h2>
        <Link href="/admin/laporan" className={`${LINK_CLASS} inline-flex min-h-11 items-center text-sm`}>
          Lihat laporan
        </Link>
      </div>
      <dl className="grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 md:p-5 xl:grid-cols-4">
        {figures.map((f) => (
          <div key={f.label} className="flex flex-col gap-1">
            <dt className="text-sm text-muted-foreground">{f.label}</dt>
            <dd>
              <FigureValue figure={f} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

interface Trend {
  spark: React.ReactNode
  /** Ringkasan sparkline untuk pembaca layar; sparkline-nya sendiri aria-hidden. */
  summary: string
}

interface Figure {
  label: string
  value: string | undefined
  query: { isPending: boolean; refetch: () => unknown }
  trend: Trend | undefined
}

function trend<K extends string>(rows: ({ tanggal: string } & Record<K, number>)[], key: K, tone: ChartTone, format: (v: number) => string): Trend | undefined {
  const peak = peakDay(rows, key)
  // Bulan tanpa kejadian: tanpa garis datar di nol, angkanya sudah cukup.
  if (!peak) return undefined
  return {
    spark: <Sparkline rows={rows} dataKey={key} tone={tone} />,
    summary: `Per hari bulan ini, tertinggi ${format(peak.value)} pada ${formatTanggalPendek(peak.tanggal)}.`,
  }
}

function FigureValue({ figure }: { figure: Figure }) {
  if (figure.query.isPending) return <Skeleton className="h-9 w-32" aria-label={`Memuat ${figure.label.toLowerCase()}`} />
  if (figure.value === undefined)
    return (
      <button type="button" className={`${LINK_CLASS} min-h-11 text-sm`} onClick={() => void figure.query.refetch()}>
        Gagal dimuat, coba lagi
      </button>
    )
  return (
    <div className="flex flex-col gap-2">
      <span className="text-h2 font-bold tabular-nums">{figure.value}</span>
      {figure.trend && (
        <>
          {figure.trend.spark}
          <span className="sr-only">{figure.trend.summary}</span>
        </>
      )}
    </div>
  )
}
