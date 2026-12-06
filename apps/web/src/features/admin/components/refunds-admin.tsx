"use client"

import { Undo2 } from "lucide-react"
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
import { ApiError } from "@/lib/api-client"
import { paymentMethodLabel, REFUND_STATUS_META } from "@/lib/enum-labels"
import { getAdminErrorMessage } from "@/lib/error-messages"
import { formatRupiah } from "@/lib/format"
import { formatTanggalJam } from "@/lib/time"
import type { AdminRefund, RefundSyncResult } from "@/types/api/admin"
import type { RefundStatus } from "@/types/api/enums"
import { useAdminRefunds, useCompleteRefund, useSyncRefund } from "../queries"
import { noteError, REFUND_HINT_LABEL, refundActions } from "../refund-rules"
import { DecisionDialog, DetailRow, ReasonField, StatusTabs, useQueueParams, type PendingDecision } from "./admin-shared"

/** Urutan tab: yang perlu tindakan dulu (usulan D375). Bawaan Diajukan. */
const STATUSES = ["REQUESTED", "PROCESSING", "FAILED", "COMPLETED"] as const satisfies readonly RefundStatus[]
const OPTIONS = STATUSES.map((s) => ({ value: s, label: REFUND_STATUS_META[s].label }))

const EMPTY: Record<RefundStatus, string> = {
  REQUESTED: "Tidak ada pengembalian dana yang diajukan.",
  PROCESSING: "Tidak ada pengembalian dana yang sedang diproses gateway.",
  FAILED: "Tidak ada pengembalian dana yang gagal.",
  COMPLETED: "Belum ada pengembalian dana yang berhasil.",
}

const SYNC_TOAST: Record<RefundSyncResult["sync"]["outcome"], (r: AdminRefund) => string> = {
  PROCESSED: (r) => `Status: ${REFUND_STATUS_META[r.status].label}`,
  IGNORED: () => "Tidak ada perubahan dari gateway",
  RETRIED: () => "Belum tercatat di gateway, dikirim ulang",
  NOT_FOUND: () => "Belum ditemukan di gateway. Coba lagi sebentar.",
}

const orderLabel = (r: AdminRefund) => `pesanan ${r.order_number}`

/** /admin/pengembalian-dana (H202, usulan D375). Sheet dan catatan transfer di dalam ResetOnLeave (D263, D284). */
export function RefundsAdmin() {
  return (
    <ResetOnLeave>
      <RefundsView />
    </ResetOnLeave>
  )
}

function RefundsView() {
  const { status, page, href, setStatus } = useQueueParams(STATUSES, "REQUESTED")
  const { data, error, isPending, refetch } = useAdminRefunds(status, page)
  // Salinan baris terpilih: setelah selesai, baris keluar dari tab Diajukan, tapi Sheet tetap menampilkan hasilnya.
  const [selected, setSelected] = useState<AdminRefund | null>(null)

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-h1 font-bold text-balance">Pengembalian dana</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Uang pelanggan dari pesanan yang dibatalkan atau komplain yang dimenangkan pelanggan. Yang gagal di gateway atau dibayar tanpa
          uang elektronik dikembalikan lewat transfer manual.
        </p>
      </div>
      <StatusTabs label="Status pengembalian dana" value={status} options={OPTIONS} onChange={setStatus} />
      {isPending ? (
        <TableSkeleton label="Memuat pengembalian dana" columns={5} />
      ) : !data ? (
        errorView(error, () => void refetch())
      ) : (data.meta?.total ?? data.data.length) === 0 ? (
        <EmptyState
          icon={Undo2}
          title="Tidak ada pengembalian dana"
          description={status ? EMPTY[status] : "Pengembalian dana dari pembatalan dan putusan komplain tampil di sini."}
          className="rounded-lg border border-dashed border-border"
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Table label="Antrean pengembalian dana">
            <TableHeader>
              <TableRow>
                <TableHead>Diajukan</TableHead>
                <TableHead>Pesanan</TableHead>
                <TableHead numeric>Nominal</TableHead>
                <TableHead>Metode bayar</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Aksi</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((r) => {
                const { hint } = refundActions(r)
                return (
                  <TableRow key={r.id}>
                    <TableCell>
                      <When iso={r.created_at} />
                    </TableCell>
                    <TableCell className="font-medium tabular-nums" translate="no">
                      {r.order_number}
                    </TableCell>
                    <TableCell numeric>
                      <MoneyText amount={r.amount} />
                    </TableCell>
                    <TableCell>{paymentMethodLabel(r.payment_method)}</TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <EnumBadge meta={REFUND_STATUS_META[r.status]} />
                        {hint && <span className="text-xs text-muted-foreground">{REFUND_HINT_LABEL[hint]}</span>}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Button variant="outline" size="sm" onClick={() => setSelected(r)}>
                        Periksa<span className="sr-only">{` pengembalian dana ${orderLabel(r)} ${formatRupiah(r.amount)}`}</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <Pagination page={page} totalPages={pagesOf(data.meta?.total)} href={(p) => href({ page: p })} />
        </div>
      )}
      <RefundSheet refund={selected} onChange={setSelected} />
    </div>
  )
}

function RefundSheet({ refund: r, onChange }: { refund: AdminRefund | null; onChange: (r: AdminRefund | null) => void }) {
  const complete = useCompleteRefund()
  const sync = useSyncRefund()
  const [completing, setCompleting] = useState(false)
  const [note, setNote] = useState("")
  const [noteErr, setNoteErr] = useState<string | null>(null)
  const [decision, setDecision] = useState<PendingDecision | null>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)

  function close() {
    onChange(null)
    setCompleting(false)
    setNote("")
    setNoteErr(null)
  }

  if (!r) return <Sheet open={false} />
  const actions = refundActions(r)
  const busy = complete.isPending || sync.isPending

  function askComplete() {
    const err = noteError(note)
    setNoteErr(err)
    if (err) {
      noteRef.current?.focus()
      return
    }
    setDecision({
      title: "Tandai pengembalian dana selesai?",
      description: (
        <>
          <p>{`Pastikan ${formatRupiah(r!.amount)} untuk ${orderLabel(r!)} sudah kamu transfer ke pelanggan.`}</p>
          <p>Pelanggan diberi tahu bahwa uangnya sudah kembali. Tindakan ini tidak bisa dibatalkan.</p>
        </>
      ),
      confirmLabel: "Tandai selesai",
      pendingLabel: "Menyimpan…",
      run: async () => {
        onChange(await complete.mutateAsync([r!.id, note.trim()]))
        setCompleting(false)
        setNote("")
        toast.success("Pengembalian dana ditandai selesai")
      },
    })
  }

  async function checkStatus() {
    try {
      const { refund, sync: result } = await sync.mutateAsync([r!.id])
      onChange(refund)
      toast.info(SYNC_TOAST[result.outcome](refund))
    } catch (err) {
      toast.error(getAdminErrorMessage(err instanceof ApiError ? err.code : null))
    }
  }

  return (
    <>
      <Sheet open onOpenChange={(open) => !open && !busy && close()}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader className="pr-14">
            <SheetTitle>
              Pengembalian dana{" "}
              <span className="tabular-nums" translate="no">
                {r.order_number}
              </span>
            </SheetTitle>
            <SheetDescription asChild>
              <div className="flex flex-wrap items-center gap-2">
                <EnumBadge meta={REFUND_STATUS_META[r.status]} />
                {actions.hint && <span className="text-sm text-muted-foreground">{REFUND_HINT_LABEL[actions.hint]}</span>}
              </div>
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto overscroll-contain px-4">
            <dl className="flex flex-col gap-4">
              <DetailRow label="Nominal dikembalikan">
                <MoneyText amount={r.amount} className="text-base font-semibold" />
              </DetailRow>
              <DetailRow label="Jenis">{r.type === "FULL" ? "Penuh" : "Sebagian"}</DetailRow>
              <DetailRow label="Termasuk biaya platform">{r.includes_platform_fee ? "Ya" : "Tidak"}</DetailRow>
              <DetailRow label="Metode bayar">{paymentMethodLabel(r.payment_method)}</DetailRow>
              <DetailRow label="Alasan">{r.reason}</DetailRow>
              <DetailRow label="Diajukan">{formatTanggalJam(r.created_at)}</DetailRow>
              {r.xendit_refund_id && (
                <DetailRow label="Referensi gateway">
                  <span className="break-all" translate="no">
                    {r.xendit_refund_id}
                  </span>
                </DetailRow>
              )}
              {r.completed_at && <DetailRow label="Selesai">{formatTanggalJam(r.completed_at)}</DetailRow>}
              {r.status === "COMPLETED" && <DetailRow label="Diselesaikan lewat">{r.completed_by ? "Transfer manual admin" : "Gateway"}</DetailRow>}
              {r.completion_note && <DetailRow label="Catatan transfer">{r.completion_note}</DetailRow>}
            </dl>
            {r.status === "REQUESTED" && actions.canSync && (
              <p className="mt-4 text-sm text-muted-foreground">
                Permintaan ke gateway belum tercatat. Periksa status dulu; kalau belum ada, permintaannya dikirim ulang dengan kunci yang sama,
                jadi uang tidak kembali dua kali.
              </p>
            )}
            {completing && (
              <div className="mt-6">
                <ReasonField
                  inputRef={noteRef}
                  label="Catatan transfer"
                  value={note}
                  onChange={(v) => {
                    setNote(v)
                    if (noteErr && !noteError(v)) setNoteErr(null)
                  }}
                  error={noteErr}
                  disabled={busy}
                  hint="Misalnya bank, nomor referensi, dan tanggal transfer. Disimpan sebagai bukti, tidak dikirim ke pelanggan."
                />
              </div>
            )}
          </div>
          {(actions.canComplete || actions.canSync) && (
            <SheetFooter className="border-t border-border sm:flex-row sm:justify-end">
              {actions.canSync && (
                <Button variant="outline" size="sm" loading={sync.isPending} disabled={busy} onClick={() => void checkStatus()}>
                  {sync.isPending ? "Memeriksa…" : "Periksa status"}
                </Button>
              )}
              {actions.canComplete && !completing && (
                <Button size="sm" disabled={busy} onClick={() => setCompleting(true)}>
                  Tandai selesai
                </Button>
              )}
              {actions.canComplete && completing && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      setCompleting(false)
                      setNoteErr(null)
                    }}
                  >
                    Batal
                  </Button>
                  <Button size="sm" disabled={busy} onClick={askComplete}>
                    Simpan dan tandai selesai
                  </Button>
                </>
              )}
            </SheetFooter>
          )}
        </SheetContent>
      </Sheet>
      <DecisionDialog decision={decision} onClose={() => setDecision(null)} />
    </>
  )
}
