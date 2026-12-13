"use client"

import { ChartColumn } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useId, useState } from "react"
import { EmptyState } from "@/components/shared/empty-state"
import { MoneyText } from "@/components/shared/money-text"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Pagination } from "@/components/ui/pagination"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { errorView, pagesOf, TableSkeleton } from "@/features/wallet/components/wallet-tables"
import { ACTION_ICON } from "@/lib/action-icons"
import { MEMBERSHIP_STATUS_META, PROVIDER_TYPE_LABEL } from "@/lib/enum-labels"
import { formatAngka, formatMeter, formatPersen, formatRating } from "@/lib/format"
import { formatTanggalKalender } from "@/lib/time"
import type {
  ProviderFigures,
  ProviderReportRow,
  ReportPeriod,
  RevenueFigures,
  RevenueRow,
  TransactionFigures,
  TransactionRow,
  WorkerFigures,
  WorkerReportRow,
} from "@/types/api/admin"
import type { ReportKind } from "../api"
import { useReport } from "../queries"
import { topProviders } from "../report-charts"
import {
  CUSTOM,
  parseReportParams,
  rangeErrors,
  REPORT_TABS,
  reportHref,
  serverRangeErrors,
  type PeriodQuery,
  type RangeErrors,
  type ReportState,
} from "../report-params"
import { ChartsSkeleton, ProviderTopChart, RevenueCharts, TransactionCharts } from "./report-charts"

/**
 * /admin/laporan (PRD Frontend 5.17, W7b). Tab, periode, dan halaman di URL (DS 10). Grafik di atas tabel (usulan
 * D415, R3); tabel tetap sebagai data lengkapnya. Seluruh angka dari server; frontend tidak menjumlah ulang.
 */
export function ReportsAdmin() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  // Satu waktu acuan per kunjungan, supaya daftar bulan tidak bergeser di tengah render.
  const [now] = useState(() => new Date())
  const state = parseReportParams(params, now)
  const currentMonth = state.bulan[0]!.kunci
  const go = (href: string) => router.replace(href, { scroll: false })
  // Kunci query sama dengan isi tab (DailyReport halaman 1, PagedReport halaman URL), jadi tanpa request tambahan.
  // Hanya untuk membaca 422 rentang khusus dan mengarahkannya ke isian tanggal (H215).
  const paged = state.kind === "providers" || state.kind === "workers"
  const { error: reportError } = useReport(state.kind, state.period, paged ? state.page : 1)
  const rangeFromServer = state.pilihan === CUSTOM ? serverRangeErrors(reportError) : null
  const periodOf = (s: ReportState) =>
    s.pilihan === CUSTOM ? { dari: s.dari, sampai: s.sampai } : { bulan: s.pilihan, currentMonth }

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-h1 font-bold text-balance">Laporan</h1>
        <p className="text-sm text-muted-foreground">Setiap angka dihitung pada hari kalender WITA saat kejadiannya terjadi.</p>
      </div>
      <PeriodControls
        // Dipasang ulang setiap periode di URL berubah, supaya isian rentang khusus mengikuti URL.
        key={`${state.pilihan}|${state.dari}|${state.sampai}`}
        state={state}
        serverErrors={rangeFromServer}
        onMonth={(bulan) => go(reportHref(pathname, { tab: state.tab, bulan, currentMonth }))}
        onRange={(dari, sampai) => go(reportHref(pathname, { tab: state.tab, dari, sampai }))}
      />
      <Tabs
        value={state.tab}
        onValueChange={(next) => {
          const tab = REPORT_TABS.find((t) => t.value === next)?.value ?? REPORT_TABS[0].value
          go(reportHref(pathname, { tab, ...periodOf(state) }))
        }}
      >
        <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
          {REPORT_TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="px-3">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={state.tab} className="flex flex-col gap-4 pt-2">
          {state.period === null || rangeFromServer ? (
            <p className="text-sm text-muted-foreground">Perbaiki rentang tanggal di atas untuk menampilkan laporan.</p>
          ) : (
            <ReportBody
              kind={state.kind}
              period={state.period}
              page={state.page}
              pageHref={(page) => reportHref(pathname, { tab: state.tab, page, ...periodOf(state) })}
            />
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}

function PeriodControls({
  state,
  serverErrors,
  onMonth,
  onRange,
}: {
  state: ReportState
  /** 422 dari server untuk rentang di URL (H215). Isian baru yang diterapkan menggantikannya. */
  serverErrors: RangeErrors | null
  onMonth: (kunci: string) => void
  onRange: (dari: string, sampai: string) => void
}) {
  const selectId = useId()
  const [custom, setCustom] = useState(state.pilihan === CUSTOM)
  const [dari, setDari] = useState(state.pilihan === CUSTOM ? state.dari : "")
  const [sampai, setSampai] = useState(state.pilihan === CUSTOM ? state.sampai : "")
  // Galat dari URL yang dibuka langsung tampil sejak awal; galat isian baru tampil setelah Terapkan.
  const [errors, setErrors] = useState<RangeErrors>(state.errors)
  const [edited, setEdited] = useState(false)
  const shown = !edited && serverErrors ? serverErrors : errors

  // Galat server datang setelah laporan diminta: fokus ke isian yang salah (DS 10), sekali per galat.
  const focusTarget = serverErrors ? (serverErrors.dari ? "dari" : "sampai") : null
  useEffect(() => {
    if (focusTarget) document.getElementById(`${selectId}-${focusTarget}`)?.focus()
  }, [focusTarget, selectId])

  function apply(e: React.FormEvent) {
    e.preventDefault()
    const next = rangeErrors(dari, sampai)
    setEdited(true)
    setErrors(next)
    if (next.dari) document.getElementById(`${selectId}-dari`)?.focus()
    else if (next.sampai) document.getElementById(`${selectId}-sampai`)?.focus()
    else onRange(dari, sampai)
  }

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <div className="flex flex-col gap-2 sm:w-64">
        <Label htmlFor={selectId}>Periode</Label>
        <Select
          value={custom ? CUSTOM : state.pilihan}
          onValueChange={(v) => {
            if (v === CUSTOM) {
              setCustom(true)
              return
            }
            setCustom(false)
            onMonth(v)
          }}
        >
          <SelectTrigger id={selectId}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {state.bulan.map((b) => (
              <SelectItem key={b.kunci} value={b.kunci}>
                {b.label}
              </SelectItem>
            ))}
            <SelectItem value={CUSTOM}>Rentang khusus</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {custom && (
        <form onSubmit={apply} noValidate className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <DateField id={`${selectId}-dari`} name="dari" label="Dari tanggal" value={dari} onChange={setDari} error={shown.dari} />
          <DateField id={`${selectId}-sampai`} name="sampai" label="Sampai tanggal" value={sampai} onChange={setSampai} error={shown.sampai} />
          {/* Label kosong setinggi label isian, supaya tombol sejajar dengan input di layar lebar. */}
          <div className="flex flex-col gap-2">
            <span aria-hidden className="hidden h-5 sm:block" />
            <Button type="submit" variant="outline" icon={ACTION_ICON.saring}>
              Terapkan
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}

function DateField({ id, name, label, value, onChange, error }: { id: string; name: string; label: string; value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <div className="flex flex-col gap-2 sm:w-48">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-galat` : undefined}
      />
      {error && (
        <p id={`${id}-galat`} className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

function PeriodCaption({ period }: { period: ReportPeriod }) {
  const range = period.from === period.to ? formatTanggalKalender(period.from) : `${formatTanggalKalender(period.from)} sampai ${formatTanggalKalender(period.to)}`
  return <p className="text-sm text-muted-foreground tabular-nums">{`${range} · ${formatAngka(period.days)} hari, WITA`}</p>
}

interface ReportBodyProps {
  kind: ReportKind
  period: PeriodQuery
  page: number
  pageHref: (page: number) => string
}

function ReportBody(props: ReportBodyProps) {
  switch (props.kind) {
    case "transactions":
      return <DailyReport kind="transactions" period={props.period} />
    case "revenue":
      return <DailyReport kind="revenue" period={props.period} />
    case "providers":
      return <PagedReport {...props} kind="providers" />
    case "workers":
      return <PagedReport {...props} kind="workers" />
  }
}

// ---------------------------------------------------------------------------
// Kolom. Label mengikuti glosarium DS 9.2: pesanan, Sekarang/Terjadwal, komisi, dana cair, pelanggan, penyedia.
// ---------------------------------------------------------------------------

interface Column<Row, Totals> {
  label: string
  numeric?: boolean
  /** Nama boleh dua baris; tanggal dan angka tidak. */
  wrap?: boolean
  cell: (row: Row) => React.ReactNode
  /** Tanpa `total` = sel Total dikosongkan (misalnya rating saat ini). */
  total?: (totals: Totals) => React.ReactNode
}

const count = <K extends string>(key: K) => ({
  numeric: true,
  cell: (r: Record<K, number>) => formatAngka(r[key]),
  total: (t: Record<K, number>) => formatAngka(t[key]),
})
const money = <K extends string>(key: K) => ({
  numeric: true,
  cell: (r: Record<K, number>) => <MoneyText amount={r[key]} />,
  total: (t: Record<K, number>) => <MoneyText amount={t[key]} />,
})
const percent = <K extends string>(key: K) => ({
  numeric: true,
  cell: (r: Record<K, number | null>) => <Maybe value={r[key]} format={formatPersen} />,
  total: (t: Record<K, number | null>) => <Maybe value={t[key]} format={formatPersen} />,
})
const meters = <K extends string>(key: K) => ({
  numeric: true,
  cell: (r: Record<K, number | null>) => <Maybe value={r[key]} format={formatMeter} />,
  total: (t: Record<K, number | null>) => <Maybe value={t[key]} format={formatMeter} />,
})

/** Persen dan rata-rata `null` kalau penyebutnya nol (PRD Backend 4.4): tanda pisah, bukan 0. */
function Maybe({ value, format }: { value: number | null; format: (v: number) => string }) {
  if (value === null)
    return (
      <>
        <span aria-hidden className="text-muted-foreground">
          –
        </span>
        <span className="sr-only">tidak ada data</span>
      </>
    )
  return <>{format(value)}</>
}

const dateColumn = { label: "Tanggal", cell: (r: { tanggal: string }) => formatTanggalKalender(r.tanggal) }

const TRANSACTION_COLUMNS: Column<TransactionRow, TransactionFigures>[] = [
  dateColumn,
  { label: "Pesanan masuk", ...count("order_masuk") },
  { label: "Masuk Sekarang", ...count("order_masuk_available_now") },
  { label: "Masuk Terjadwal", ...count("order_masuk_scheduled") },
  { label: "Dibayar", ...count("order_dibayar") },
  { label: "Nilai dibayar", ...money("nilai_dibayar") },
  { label: "Selesai", ...count("order_selesai") },
  { label: "Batal", ...count("order_batal") },
  { label: "Dana dikembalikan", ...count("order_direfund") },
]

const REVENUE_COLUMNS: Column<RevenueRow, RevenueFigures>[] = [
  dateColumn,
  { label: "Pesanan dana cair", ...count("jumlah_order") },
  { label: "Harga dasar", ...money("nilai_harga_dasar") },
  { label: "Pilihan tambahan", ...money("nilai_opsi_tambahan") },
  { label: "Nilai transaksi", ...money("nilai_transaksi") },
  { label: "Komisi dipungut", ...money("fee_dipungut") },
  { label: "Komisi dikembalikan", ...money("fee_dikembalikan") },
  { label: "Pendapatan bersih", ...money("pendapatan_bersih") },
  { label: "Dana cair ke penyedia", ...money("dana_dilepas_ke_penyedia") },
  { label: "Dikembalikan ke pelanggan", ...money("dikembalikan_ke_client") },
]

const PROVIDER_COLUMNS: Column<ProviderReportRow, ProviderFigures>[] = [
  {
    label: "Penyedia",
    wrap: true,
    cell: (r) => <span className="font-medium">{r.business_name ?? "Usaha tanpa nama"}</span>,
  },
  { label: "Tipe", cell: (r) => PROVIDER_TYPE_LABEL[r.provider_type] },
  { label: "Masuk", ...count("order_masuk") },
  { label: "Diterima", ...count("order_diterima") },
  { label: "Ditolak", ...count("order_ditolak") },
  { label: "Selesai", ...count("order_selesai") },
  { label: "Lewat batas respons", ...count("sla_miss") },
  { label: "% lewat batas", ...percent("persen_sla_miss") },
  { label: "Komplain", ...count("order_disengketakan") },
  { label: "Nilai dana cair", ...money("nilai_transaksi_settled") },
  { label: "Dana cair ke penyedia", ...money("dana_dilepas") },
  {
    label: "Rating saat ini",
    numeric: true,
    cell: (r) =>
      r.rating_count_saat_ini === 0 ? (
        <span className="text-muted-foreground">Belum ada</span>
      ) : (
        `${formatRating(r.rating_average_saat_ini)} (${formatAngka(r.rating_count_saat_ini)})`
      ),
  },
]

const WORKER_COLUMNS: Column<WorkerReportRow, WorkerFigures>[] = [
  { label: "Pekerja", wrap: true, cell: (r) => <span className="font-medium">{r.display_name}</span> },
  { label: "Usaha", wrap: true, cell: (r) => r.business_name ?? "Usaha tanpa nama" },
  { label: "Keanggotaan", cell: (r) => MEMBERSHIP_STATUS_META[r.membership_status].label },
  { label: "Selesai sebagai penanggung jawab", ...count("order_selesai_sebagai_pj") },
  { label: "Tawaran masuk", ...count("tawaran_masuk") },
  { label: "Tawaran ditolak", ...count("tawaran_ditolak") },
  { label: "Lewat batas respons", ...count("sla_miss") },
  { label: "% lewat batas", ...percent("persen_sla_miss") },
  { label: "Tiba di lokasi", ...count("checkin_total") },
  { label: "Dalam radius", ...count("checkin_valid") },
  { label: "% dalam radius", ...percent("persen_valid") },
  { label: "Rata-rata jarak", ...meters("rata_jarak_meter") },
  { label: "Rata-rata akurasi GPS", ...meters("rata_akurasi_gps") },
]

const REPORT_META = {
  transactions: {
    label: "Laporan transaksi",
    note: "Pesanan batal mencakup yang ditolak, dibatalkan, dan kedaluwarsa. Nilai dibayar adalah total pesanan yang lunas di hari itu.",
  },
  revenue: {
    label: "Laporan pendapatan",
    note: "Hanya pesanan yang dananya sudah cair, pada hari dana cair. Nilai transaksi = pendapatan bersih + dana cair ke penyedia + dikembalikan ke pelanggan.",
  },
  providers: {
    label: "Laporan penyedia",
    note: "Penyedia dengan minimal satu kejadian di periode ini, urut dari pesanan masuk terbanyak. Rating adalah nilai saat ini, bukan per periode.",
  },
  workers: {
    label: "Laporan pekerja",
    note: "Pekerja dengan minimal satu kejadian di periode ini. Dalam radius = kedatangan yang lolos pemeriksaan lokasi.",
  },
} as const satisfies Record<ReportKind, { label: string; note: string }>

function ReportTable<Row, Totals>({
  label,
  columns,
  rows,
  rowKey,
  totals,
  totalLabel,
}: {
  label: string
  columns: Column<Row, Totals>[]
  rows: Row[]
  rowKey: (row: Row) => string
  totals: Totals
  totalLabel: string
}) {
  return (
    <Table label={label}>
      <TableHeader>
        <TableRow>
          {columns.map((c) => (
            <TableHead key={c.label} numeric={c.numeric}>
              {c.label}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={rowKey(row)}>
            {columns.map((c) => (
              <TableCell key={c.label} numeric={c.numeric} className={c.wrap ? "min-w-36 whitespace-normal" : undefined}>
                {c.cell(row)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          {columns.map((c, i) => (
            <TableCell key={c.label} numeric={c.numeric}>
              {i === 0 ? totalLabel : c.total ? c.total(totals) : null}
            </TableCell>
          ))}
        </TableRow>
      </TableFooter>
    </Table>
  )
}

function DailyReport({ kind, period }: { kind: "transactions" | "revenue"; period: PeriodQuery }) {
  const { data, error, isPending, refetch } = useReport(kind, period)
  if (isPending)
    return (
      <>
        <ChartsSkeleton />
        <TableSkeleton label={`Memuat ${REPORT_META[kind].label.toLowerCase()}`} columns={6} />
      </>
    )
  if (!data) return errorView(error, () => void refetch())
  const report = data.data
  return (
    <>
      <div className="flex flex-col gap-1">
        <PeriodCaption period={report.period} />
        <p className="text-sm text-muted-foreground">{REPORT_META[kind].note}</p>
      </div>
      {kind === "transactions" ? (
        <TransactionCharts rows={report.rows as TransactionRow[]} totals={report.totals as TransactionFigures} />
      ) : (
        <RevenueCharts rows={report.rows as RevenueRow[]} totals={report.totals as RevenueFigures} />
      )}
      {kind === "transactions" ? (
        <ReportTable
          label={REPORT_META.transactions.label}
          columns={TRANSACTION_COLUMNS}
          rows={report.rows as TransactionRow[]}
          totals={report.totals as TransactionFigures}
          rowKey={(r) => r.tanggal}
          totalLabel="Total"
        />
      ) : (
        <ReportTable
          label={REPORT_META.revenue.label}
          columns={REVENUE_COLUMNS}
          rows={report.rows as RevenueRow[]}
          totals={report.totals as RevenueFigures}
          rowKey={(r) => r.tanggal}
          totalLabel="Total"
        />
      )}
    </>
  )
}

function PagedReport({ kind, period, page, pageHref }: Omit<ReportBodyProps, "kind"> & { kind: "providers" | "workers" }) {
  const { data, error, isPending, refetch } = useReport(kind, period, page)
  if (isPending) return <TableSkeleton label={`Memuat ${REPORT_META[kind].label.toLowerCase()}`} columns={6} />
  if (!data) return errorView(error, () => void refetch())
  const report = data.data
  const total = data.meta?.total ?? report.rows.length
  const noun = kind === "providers" ? "penyedia" : "pekerja"
  return (
    <>
      <div className="flex flex-col gap-1">
        <PeriodCaption period={report.period} />
        <p className="text-sm text-muted-foreground">{REPORT_META[kind].note}</p>
      </div>
      {total === 0 ? (
        <EmptyState
          icon={ChartColumn}
          title={`Belum ada kegiatan ${noun}`}
          description={`Tidak ada ${noun} dengan pesanan, tawaran, atau kedatangan di periode ini.`}
          className="rounded-lg border border-dashed border-border"
        />
      ) : (
        <div className="flex flex-col gap-4">
          {kind === "providers" && <ProviderTopChart rows={topProviders(report.rows as ProviderReportRow[], page)} />}
          {kind === "providers" ? (
            <ReportTable
              label={REPORT_META.providers.label}
              columns={PROVIDER_COLUMNS}
              rows={report.rows as ProviderReportRow[]}
              totals={report.totals as ProviderFigures}
              rowKey={(r) => r.provider_profile_id}
              totalLabel={`Total ${formatAngka(total)} ${noun}`}
            />
          ) : (
            <ReportTable
              label={REPORT_META.workers.label}
              columns={WORKER_COLUMNS}
              rows={report.rows as WorkerReportRow[]}
              totals={report.totals as WorkerFigures}
              rowKey={(r) => r.worker_id}
              totalLabel={`Total ${formatAngka(total)} ${noun}`}
            />
          )}
          <Pagination page={page} totalPages={pagesOf(total)} href={pageHref} />
        </div>
      )}
    </>
  )
}
