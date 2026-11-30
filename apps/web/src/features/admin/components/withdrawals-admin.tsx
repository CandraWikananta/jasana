"use client"

import { Landmark } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/shared/empty-state"
import { MoneyText } from "@/components/shared/money-text"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { EnumBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import { Pagination } from "@/components/ui/pagination"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { errorView, pagesOf, TableSkeleton, When } from "@/features/wallet/components/wallet-tables"
import { maskedAccount } from "@/features/wallet/withdrawal"
import { ApiError } from "@/lib/api-client"
import { BANK_LABEL, WITHDRAWAL_STATUS_META } from "@/lib/enum-labels"
import { getAdminErrorMessage } from "@/lib/error-messages"
import { formatRupiah } from "@/lib/format"
import { formatTanggalJam } from "@/lib/time"
import type { AdminWithdrawal } from "@/types/api/admin"
import type { WithdrawalStatus } from "@/types/api/enums"
import { useAdminWithdrawals, useApproveWithdrawal, useRejectWithdrawal, useSyncWithdrawal } from "../queries"
import { DecisionDialog, DetailRow, ReasonField, reasonError, StatusFilter, useQueueParams, type PendingDecision } from "./admin-shared"

const STATUSES = ["REQUESTED", "APPROVED", "DISBURSING", "COMPLETED", "REJECTED", "FAILED", "REVERSED"] as const satisfies readonly WithdrawalStatus[]
const OPTIONS = STATUSES.map((s) => ({ value: s, label: WITHDRAWAL_STATUS_META[s].label }))
/** Status yang masih bisa berubah di Xendit (SYNCABLE di withdrawals.service.ts). */
const SYNCABLE: ReadonlySet<WithdrawalStatus> = new Set(["APPROVED", "DISBURSING", "COMPLETED"])

const businessName = (w: AdminWithdrawal) => w.provider.business_name ?? "Usaha tanpa nama"

/** /admin/pencairan (PRD Frontend 5.17). Sheet dan isian alasan di dalam ResetOnLeave (D263, D284). */
export function WithdrawalsAdmin() {
  return (
    <ResetOnLeave>
      <WithdrawalsView />
    </ResetOnLeave>
  )
}

function WithdrawalsView() {
  const { status, page, href, setStatus } = useQueueParams(STATUSES, "REQUESTED")
  const { data, error, isPending, refetch } = useAdminWithdrawals(status, page)
  // Salinan baris terpilih: setelah disetujui, baris keluar dari filter Menunggu, tapi Sheet tetap menampilkan hasilnya.
  const [selected, setSelected] = useState<AdminWithdrawal | null>(null)

  return (
    <div className="flex w-full flex-col gap-6">
      <h1 className="text-h1 font-bold text-balance">Pencairan</h1>
      <StatusFilter value={status} options={OPTIONS} onChange={setStatus} />
      {isPending ? (
        <TableSkeleton label="Memuat pencairan" columns={5} />
      ) : !data ? (
        errorView(error, () => void refetch())
      ) : (data.meta?.total ?? data.data.length) === 0 ? (
        <EmptyState
          icon={Landmark}
          title="Tidak ada pencairan"
          description={status ? `Belum ada pencairan berstatus ${WITHDRAWAL_STATUS_META[status].label.toLowerCase()}.` : "Pengajuan Tarik saldo dari usaha tampil di sini."}
          className="rounded-lg border border-dashed border-border"
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Table label="Antrean pencairan">
            <TableHeader>
              <TableRow>
                <TableHead>Diajukan</TableHead>
                <TableHead>Usaha</TableHead>
                <TableHead numeric>Nominal</TableHead>
                <TableHead>Rekening</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Aksi</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((w) => (
                <TableRow key={w.id}>
                  <TableCell>
                    <When iso={w.created_at} />
                  </TableCell>
                  <TableCell className="font-medium">{businessName(w)}</TableCell>
                  <TableCell numeric>
                    <MoneyText amount={w.amount} />
                  </TableCell>
                  <TableCell>{maskedAccount(w.bank_code, w.bank_account_number)}</TableCell>
                  <TableCell>
                    <EnumBadge meta={WITHDRAWAL_STATUS_META[w.status]} />
                  </TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" onClick={() => setSelected(w)}>
                      Periksa<span className="sr-only">{` pencairan ${businessName(w)} ${formatRupiah(w.amount)}`}</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination page={page} totalPages={pagesOf(data.meta?.total)} href={(p) => href({ page: p })} />
        </div>
      )}
      <WithdrawalSheet withdrawal={selected} onChange={setSelected} />
    </div>
  )
}

function WithdrawalSheet({ withdrawal: w, onChange }: { withdrawal: AdminWithdrawal | null; onChange: (w: AdminWithdrawal | null) => void }) {
  const approve = useApproveWithdrawal()
  const reject = useRejectWithdrawal()
  const sync = useSyncWithdrawal()
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState("")
  const [reasonErr, setReasonErr] = useState<string | null>(null)
  const [decision, setDecision] = useState<PendingDecision | null>(null)
  const reasonRef = useRef<HTMLTextAreaElement>(null)

  function close() {
    onChange(null)
    setRejecting(false)
    setReason("")
    setReasonErr(null)
  }

  if (!w) return <Sheet open={false} />
  const account = `${BANK_LABEL[w.bank_code]} ${w.bank_account_number}`
  const merge = (next: Partial<AdminWithdrawal>) => onChange({ ...w, ...next })

  const askApprove = (retry: boolean) =>
    setDecision({
      title: retry ? "Kirim ulang pencairan ini?" : "Setujui pencairan ini?",
      description: (
        <>
          <p>
            {`${formatRupiah(w.net_amount)} dikirim ke ${account} a.n. ${w.bank_account_name}.`}
          </p>
          <p>
            {retry
              ? "Pengiriman sebelumnya belum pasti. Kirim ulang memakai kunci yang sama, jadi uang tidak terkirim dua kali."
              : "Setelah disetujui, dana langsung dikirim lewat gateway dan tidak bisa dibatalkan."}
          </p>
        </>
      ),
      confirmLabel: retry ? "Kirim ulang" : "Setujui dan kirim",
      pendingLabel: "Mengirim…",
      run: async () => {
        const result = await approve.mutateAsync([w.id])
        merge(result)
        if (result.status === "FAILED") toast.error("Ditolak gateway. Saldo dikembalikan ke usaha.")
        else toast.success("Pencairan disetujui dan sedang dikirim")
      },
    })

  function askReject() {
    const err = reasonError(reason)
    setReasonErr(err)
    if (err) {
      reasonRef.current?.focus()
      return
    }
    setDecision({
      title: "Tolak pencairan ini?",
      description: <p>{`Saldo ${formatRupiah(w!.amount)} dikembalikan penuh ke ${businessName(w!)}, termasuk biaya admin.`}</p>,
      confirmLabel: "Tolak pencairan",
      pendingLabel: "Menolak…",
      destructive: true,
      run: async () => {
        merge(await reject.mutateAsync([w!.id, reason.trim()]))
        setRejecting(false)
        toast.success("Pencairan ditolak")
      },
    })
  }

  async function checkStatus() {
    try {
      const { withdrawal, sync: result } = await sync.mutateAsync([w!.id])
      merge(withdrawal)
      if (result.outcome === "NOT_FOUND") toast.info("Pencairan belum ditemukan di gateway. Coba lagi sebentar.")
      else toast.info(`Status: ${WITHDRAWAL_STATUS_META[withdrawal.status].label}`)
    } catch (err) {
      toast.error(getAdminErrorMessage(err instanceof ApiError ? err.code : null))
    }
  }

  const busy = approve.isPending || reject.isPending || sync.isPending

  return (
    <>
      <Sheet open onOpenChange={(open) => !open && !busy && close()}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader className="pr-14">
            <SheetTitle>{businessName(w)}</SheetTitle>
            <SheetDescription asChild>
              <div>
                <EnumBadge meta={WITHDRAWAL_STATUS_META[w.status]} />
              </div>
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto overscroll-contain px-4">
            <dl className="flex flex-col gap-4">
              <DetailRow label="Nominal diajukan">
                <MoneyText amount={w.amount} />
              </DetailRow>
              <DetailRow label="Biaya admin">
                <MoneyText amount={w.admin_fee} />
              </DetailRow>
              <DetailRow label="Diterima di rekening">
                <MoneyText amount={w.net_amount} className="text-base font-semibold" />
              </DetailRow>
              {/* Nomor utuh hanya di sini (usulan D341); tabel memakai nomor tersamar. */}
              <DetailRow label="Rekening tujuan">
                <span className="tabular-nums" translate="no">
                  {account}
                </span>
              </DetailRow>
              <DetailRow label="Atas nama">{w.bank_account_name}</DetailRow>
              <DetailRow label="Diajukan">{formatTanggalJam(w.created_at)}</DetailRow>
              {w.reviewed_at && <DetailRow label="Diperiksa admin">{formatTanggalJam(w.reviewed_at)}</DetailRow>}
              {w.completed_at && <DetailRow label="Dana terkirim">{formatTanggalJam(w.completed_at)}</DetailRow>}
              {w.reversed_at && <DetailRow label="Dikembalikan bank">{formatTanggalJam(w.reversed_at)}</DetailRow>}
              {w.failure_code && (
                <DetailRow label="Kode dari gateway">
                  <span translate="no">{w.failure_code}</span>
                </DetailRow>
              )}
              {w.rejection_reason && <DetailRow label="Alasan penolakan">{w.rejection_reason}</DetailRow>}
            </dl>
            {w.status === "APPROVED" && (
              <p className="mt-4 text-sm text-muted-foreground">
                Pengiriman ke gateway belum pasti berhasil. Periksa status dulu, lalu kirim ulang kalau belum tercatat.
              </p>
            )}
            {rejecting && (
              <div className="mt-6">
                <ReasonField
                  inputRef={reasonRef}
                  value={reason}
                  onChange={(v) => {
                    setReason(v)
                    if (reasonErr && !reasonError(v)) setReasonErr(null)
                  }}
                  error={reasonErr}
                  disabled={busy}
                  hint="Alasan dikirim ke pemilik usaha."
                />
              </div>
            )}
          </div>
          <SheetFooter className="border-t border-border sm:flex-row sm:justify-end">
            {w.status === "REQUESTED" && !rejecting && (
              <>
                <Button variant="outline" size="sm" disabled={busy} onClick={() => setRejecting(true)}>
                  Tolak
                </Button>
                <Button size="sm" disabled={busy} onClick={() => askApprove(false)}>
                  Setujui
                </Button>
              </>
            )}
            {w.status === "REQUESTED" && rejecting && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setRejecting(false)
                    setReasonErr(null)
                  }}
                >
                  Batal
                </Button>
                <Button size="sm" disabled={busy} onClick={askReject}>
                  Tolak pencairan
                </Button>
              </>
            )}
            {SYNCABLE.has(w.status) && (
              <Button variant="outline" size="sm" loading={sync.isPending} disabled={busy} onClick={() => void checkStatus()}>
                {sync.isPending ? "Memeriksa…" : "Periksa status"}
              </Button>
            )}
            {w.status === "APPROVED" && (
              <Button size="sm" disabled={busy} onClick={() => askApprove(true)}>
                Kirim ulang
              </Button>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>
      <DecisionDialog decision={decision} onClose={() => setDecision(null)} />
    </>
  )
}
