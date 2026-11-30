"use client"

import { ArrowLeftRight, Landmark } from "lucide-react"
import Link from "next/link"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { LINK_CLASS } from "@/components/shared/link-class"
import { MoneyText } from "@/components/shared/money-text"
import { EnumBadge } from "@/components/shared/status-badge"
import { Pagination } from "@/components/ui/pagination"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ApiError } from "@/lib/api-client"
import { LEDGER_TYPE_LABEL, WITHDRAWAL_STATUS_META } from "@/lib/enum-labels"
import { getErrorMessage } from "@/lib/error-messages"
import { formatRupiah } from "@/lib/format"
import { formatJam, formatTanggal } from "@/lib/time"
import { WALLET_PAGE_SIZE } from "../api"
import { useWalletTransactions, useWithdrawals } from "../queries"
import { maskedAccount } from "../withdrawal"

/** Tanggal dan jam dua baris, supaya tabel muat di samping sidebar pada 1280 px. */
export function When({ iso }: { iso: string }) {
  return (
    <>
      <span className="block">{formatTanggal(iso)}</span>
      <span className="block text-muted-foreground">{formatJam(iso)}</span>
    </>
  )
}

// shortcut: ?halaman= di atas jumlah halaman menampilkan tabel tanpa baris dan tautan Sebelumnya, tanpa koreksi
// otomatis. Cukup selama halaman hanya dibuat oleh Pagination sendiri; tambahkan pengalihan kalau tautan dibagikan.
export const pagesOf = (total: number | undefined) => Math.max(1, Math.ceil((total ?? 0) / WALLET_PAGE_SIZE))

/** Perubahan saldo bertanda; nol tidak ditulis "Rp0" supaya kolom yang berubah mudah dibaca. */
function Delta({ amount }: { amount: number }) {
  if (amount === 0)
    return (
      <>
        <span aria-hidden className="text-muted-foreground">
          –
        </span>
        <span className="sr-only">tidak berubah</span>
      </>
    )
  return <span className="tabular-nums">{amount > 0 ? `+${formatRupiah(amount)}` : formatRupiah(amount)}</span>
}

export function TableSkeleton({ label, columns }: { label: string; columns: number }) {
  return (
    <div aria-busy="true" aria-label={label} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="flex gap-4">
          {Array.from({ length: columns }, (_, i) => (
            <Skeleton key={i} className="h-5 flex-1" />
          ))}
        </div>
      ))}
    </div>
  )
}

export const errorView = (error: unknown, retry: () => void) => (
  <ErrorState message={getErrorMessage(error instanceof ApiError ? error.code : null)} onRetry={retry} />
)

/** Riwayat ledger (PRD Frontend 5.11): tanggal, jenis berlabel, perubahan dan saldo setelahnya, tautan pesanan. */
export function LedgerTable({ page, href }: { page: number; href: (page: number) => string }) {
  const { data, error, isPending, refetch } = useWalletTransactions(page)
  if (isPending) return <TableSkeleton label="Memuat riwayat saldo" columns={5} />
  if (!data) return errorView(error, () => void refetch())
  const total = data.meta?.total ?? data.data.length
  if (total === 0) {
    return (
      <EmptyState
        icon={ArrowLeftRight}
        title="Belum ada perubahan saldo"
        description="Setiap pesanan yang dibayar, dana yang cair, dan pencairan tercatat di sini."
        className="rounded-lg border border-dashed border-border"
      />
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <Table label="Riwayat saldo">
        <TableHeader>
          <TableRow>
            <TableHead>Tanggal</TableHead>
            <TableHead>Jenis</TableHead>
            <TableHead numeric>Tersedia</TableHead>
            <TableHead numeric>Tertahan</TableHead>
            <TableHead numeric>Saldo tersedia</TableHead>
            <TableHead numeric>Saldo tertahan</TableHead>
            <TableHead>Pesanan</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.data.map((row) => (
            <TableRow key={row.id}>
              <TableCell>
                <When iso={row.created_at} />
              </TableCell>
              <TableCell className="font-medium">{LEDGER_TYPE_LABEL[row.type]}</TableCell>
              <TableCell numeric>
                <Delta amount={row.amount_available_delta} />
              </TableCell>
              <TableCell numeric>
                <Delta amount={row.amount_pending_delta} />
              </TableCell>
              <TableCell numeric>
                <MoneyText amount={row.balance_available_after} />
              </TableCell>
              <TableCell numeric>
                <MoneyText amount={row.balance_pending_after} />
              </TableCell>
              <TableCell>
                {row.order_id ? (
                  <Link href={`/usaha/pesanan/${row.order_id}`} translate="no" className={`${LINK_CLASS} tabular-nums`}>
                    {row.order_number ?? "Lihat pesanan"}
                  </Link>
                ) : (
                  <>
                    <span aria-hidden className="text-muted-foreground">
                      –
                    </span>
                    <span className="sr-only">tidak terkait pesanan</span>
                  </>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Pagination page={page} totalPages={pagesOf(total)} href={href} />
    </div>
  )
}

/** Riwayat pencairan dengan status (PRD Frontend 5.11). Nomor rekening tersamar. */
export function WithdrawalsTable({ page, href }: { page: number; href: (page: number) => string }) {
  const { data, error, isPending, refetch } = useWithdrawals(page)
  if (isPending) return <TableSkeleton label="Memuat riwayat pencairan" columns={5} />
  if (!data) return errorView(error, () => void refetch())
  const total = data.meta?.total ?? data.data.length
  if (total === 0) {
    return (
      <EmptyState
        icon={Landmark}
        title="Belum ada pencairan"
        description="Pengajuan Tarik saldo beserta statusnya tampil di sini."
        className="rounded-lg border border-dashed border-border"
      />
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <Table label="Riwayat pencairan">
        <TableHeader>
          <TableRow>
            <TableHead>Diajukan</TableHead>
            <TableHead numeric>Nominal</TableHead>
            <TableHead numeric>Biaya admin</TableHead>
            <TableHead numeric>Diterima</TableHead>
            <TableHead>Rekening</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.data.map((w) => (
            <TableRow key={w.id}>
              <TableCell>
                <When iso={w.created_at} />
              </TableCell>
              <TableCell numeric>
                <MoneyText amount={w.amount} />
              </TableCell>
              <TableCell numeric>
                <MoneyText amount={w.admin_fee} />
              </TableCell>
              <TableCell numeric className="font-semibold">
                <MoneyText amount={w.net_amount} />
              </TableCell>
              <TableCell>
                <span className="block">{maskedAccount(w.bank_code, w.bank_account_number)}</span>
                <span className="block max-w-48 truncate text-muted-foreground" title={w.bank_account_name}>
                  {w.bank_account_name}
                </span>
              </TableCell>
              <TableCell className="whitespace-normal">
                <EnumBadge meta={WITHDRAWAL_STATUS_META[w.status]} />
                {w.status === "REJECTED" && w.rejection_reason && (
                  <p className="mt-1.5 max-w-xs text-sm break-words text-muted-foreground">Alasan: {w.rejection_reason}</p>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Pagination page={page} totalPages={pagesOf(total)} href={href} />
    </div>
  )
}
