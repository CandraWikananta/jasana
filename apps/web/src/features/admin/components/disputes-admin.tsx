"use client"

import { ChevronLeft, MessageSquareWarning } from "lucide-react"
import Link from "next/link"
import { useId, useRef, useState } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { LINK_CLASS } from "@/components/shared/link-class"
import { MoneyText } from "@/components/shared/money-text"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { EnumBadge, StatusBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Pagination } from "@/components/ui/pagination"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { useMe } from "@/features/auth/queries"
import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"
import { DisputeSummary } from "@/features/orders/components/dispute-card"
import { OrderTimeline } from "@/features/orders/components/order-timeline"
import { useDispute, useOrder } from "@/features/orders/queries"
import { errorView, pagesOf, TableSkeleton, When } from "@/features/wallet/components/wallet-tables"
import { amountOf, digitsOnly } from "@/features/wallet/withdrawal"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError, isNotFound } from "@/lib/api-client"
import { ADMIN_DISPUTE_FILTER, DISPUTE_CATEGORY_LABEL, DISPUTE_DECISION_LABEL, DISPUTE_STATUS_META, PROVIDER_TYPE_LABEL } from "@/lib/enum-labels"
import { getErrorMessage } from "@/lib/error-messages"
import { formatAngka, formatRupiah } from "@/lib/format"
import { formatTanggalJam } from "@/lib/time"
import type { DisputeDecision, ResolveDisputeBody } from "@/types/api/admin"
import type { DisputeDetail } from "@/types/api/dispute"
import type { DisputeStatus } from "@/types/api/enums"
import type { OrderDetail } from "@/types/api/order"
import { disputeImpact, type DisputeImpact } from "../dispute-impact"
import { useAdminDisputes, useResolveDispute, useReviewDispute } from "../queries"
import { DecisionDialog, StatusFilter, useQueueParams, type PendingDecision } from "./admin-shared"

const STATUSES = ADMIN_DISPUTE_FILTER.map((o) => o.value)
const RAISED_BY = { CLIENT: "Pelanggan", PROVIDER: "Penyedia" } as const

// ---------------------------------------------------------------------------
// /admin/komplain
// ---------------------------------------------------------------------------

/** /admin/komplain: antrean terlama dulu, bawaan yang baru dibuka (usulan D339). */
export function DisputesAdmin() {
  return (
    <ResetOnLeave>
      <DisputesView />
    </ResetOnLeave>
  )
}

function DisputesView() {
  const { status, page, href, setStatus } = useQueueParams<DisputeStatus>(STATUSES, "OPEN")
  const { data, error, isPending, refetch } = useAdminDisputes(status, page)

  return (
    <div className="flex w-full flex-col gap-6">
      <h1 className="text-h1 font-bold text-balance">Komplain</h1>
      <StatusFilter value={status} options={ADMIN_DISPUTE_FILTER} onChange={setStatus} />
      {isPending ? (
        <TableSkeleton label="Memuat komplain" columns={5} />
      ) : !data ? (
        errorView(error, () => void refetch())
      ) : (data.meta?.total ?? data.data.length) === 0 ? (
        <EmptyState
          icon={MessageSquareWarning}
          title="Tidak ada komplain"
          description={status ? "Tidak ada komplain dengan status ini." : "Komplain dari pelanggan dan penyedia tampil di sini."}
          className="rounded-lg border border-dashed border-border"
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Table label="Antrean komplain">
            <TableHeader>
              <TableRow>
                <TableHead>Dibuka</TableHead>
                <TableHead>Pesanan</TableHead>
                <TableHead>Alasan</TableHead>
                <TableHead>Diajukan oleh</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((d) => (
                <TableRow key={d.id}>
                  <TableCell>
                    <When iso={d.created_at} />
                  </TableCell>
                  <TableCell>
                    <Link href={`/admin/komplain/${d.id}`} translate="no" className={`${LINK_CLASS} tabular-nums`}>
                      {d.order_number}
                    </Link>
                  </TableCell>
                  <TableCell>{DISPUTE_CATEGORY_LABEL[d.category]}</TableCell>
                  <TableCell>{RAISED_BY[d.raised_by_role]}</TableCell>
                  <TableCell>
                    <EnumBadge meta={DISPUTE_STATUS_META[d.status]} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination page={page} totalPages={pagesOf(data.meta?.total)} href={(p) => href({ page: p })} />
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// /admin/komplain/[id]
// ---------------------------------------------------------------------------

/** Matriks 2.9 penampil A: bukti, seluruh pesan dalam order, riwayat status, lalu putusan. */
export function DisputeReview({ id }: { id: string }) {
  return (
    <ResetOnLeave>
      <DisputeReviewView id={id} />
    </ResetOnLeave>
  )
}

function DisputeReviewView({ id }: { id: string }) {
  const dispute = useDispute(id)
  const d = dispute.data

  if (dispute.isPending) return <ReviewSkeleton />
  if (!d) {
    if (isNotFound(dispute.error))
      return (
        <EmptyState
          icon={MessageSquareWarning}
          title="Komplain tidak ditemukan"
          description="Tautannya mungkin salah atau komplainnya sudah tidak ada."
          action={
            <Button asChild variant="outline">
              <Link href="/admin/komplain">Ke daftar komplain</Link>
            </Button>
          }
        />
      )
    return <ErrorState message={getErrorMessage(dispute.error instanceof ApiError ? dispute.error.code : null)} onRetry={() => void dispute.refetch()} />
  }
  return <DisputeReviewLoaded d={d} onRetry={() => void dispute.refetch()} />
}

/** Dipisah supaya GET /orders/:id baru jalan setelah id pesanan diketahui. */
function DisputeReviewLoaded({ d, onRetry }: { d: DisputeDetail; onRetry: () => void }) {
  const order = useOrder(d.order_id)
  const me = useMe()
  const o = order.data

  return (
    <div className="grid w-full gap-6 lg:grid-cols-5 lg:items-start lg:gap-8">
      <div className="flex min-w-0 flex-col gap-6 lg:col-span-3">
        <header className="flex flex-col gap-3">
          <Button asChild variant="ghost" className="-ml-3 self-start">
            <Link href="/admin/komplain">
              <ChevronLeft aria-hidden />
              Komplain
            </Link>
          </Button>
          <h1 className="text-h1 font-bold text-balance break-words">{o?.listing.title ?? "Komplain"}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={d.order.status} />
          </div>
          <p className="text-sm text-muted-foreground">
            Nomor pesanan{" "}
            <span translate="no" className="font-semibold text-foreground tabular-nums">
              {d.order_number}
            </span>
          </p>
        </header>

        <OrderFacts order={o} loading={order.isPending} failed={order.isError} onRetry={() => void order.refetch()} totals={d.order} />

        <DisputeSummary
          dispute={d}
          loading={false}
          failed={false}
          onRetry={onRetry}
          meId={me.data?.id ?? ""}
          clientId={o?.client_id ?? ""}
        />

        <MessagesEvidence dispute={d} order={o} />

        <section aria-labelledby="judul-riwayat" className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 md:p-5">
          <h2 id="judul-riwayat" className="text-h3 font-semibold">
            Riwayat pesanan
          </h2>
          <OrderTimeline orderId={d.order_id} self="ADMIN" />
        </section>
      </div>

      <aside
        aria-labelledby="judul-putusan"
        className="flex min-w-0 flex-col gap-5 rounded-lg border border-border bg-card p-4 md:p-5 lg:sticky lg:top-24 lg:col-span-2"
      >
        <h2 id="judul-putusan" className="text-h3 font-semibold">
          Putusan
        </h2>
        <DecisionPanel dispute={d} />
      </aside>
    </div>
  )
}

function ReviewSkeleton() {
  return (
    <div className="grid w-full gap-6 lg:grid-cols-5 lg:gap-8" aria-busy="true" aria-label="Memuat komplain">
      <div className="flex flex-col gap-4 lg:col-span-3">
        <Skeleton className="h-9 w-32" />
        <Skeleton className="h-9 w-3/4" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
      <Skeleton className="h-72 w-full lg:col-span-2" />
    </div>
  )
}

function OrderFacts({
  order,
  loading,
  failed,
  onRetry,
  totals,
}: {
  order: OrderDetail | undefined
  loading: boolean
  failed: boolean
  onRetry: () => void
  totals: DisputeDetail["order"]
}) {
  return (
    <section aria-labelledby="judul-pesanan" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 md:p-5">
      <h2 id="judul-pesanan" className="text-h3 font-semibold">
        Pesanan
      </h2>
      {!order && loading && <Skeleton className="h-24 w-full" />}
      {!order && !loading && failed && <ErrorState message="Rincian pesanan gagal dimuat." onRetry={onRetry} />}
      {order && (
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <Fact term="Pelanggan">{order.client_name}</Fact>
          <Fact term="Penyedia">{`${order.provider.business_name ?? "Perorangan"} (${PROVIDER_TYPE_LABEL[order.provider.provider_type]})`}</Fact>
          <Fact term="Penanggung jawab">{order.assigned_worker?.name ?? "Belum ada"}</Fact>
          <Fact term="Total dibayar">
            <MoneyText amount={totals.total_amount} />
          </Fact>
        </dl>
      )}
    </section>
  )
}

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="font-medium break-words">{children}</dd>
    </div>
  )
}

/** Seluruh pesan dalam order sebagai bukti (D79), read-only, terlama di atas. Teks biasa, tidak pernah HTML. */
function MessagesEvidence({ dispute, order }: { dispute: DisputeDetail; order: OrderDetail | undefined }) {
  const label = (role: string) => {
    if (role === "CLIENT") return order ? `${order.client_name}, pelanggan` : "Pelanggan"
    if (role === "PROVIDER") return order?.provider.business_name ?? "Penyedia"
    if (role === "WORKER") return "Penanggung jawab"
    return "Sistem"
  }
  return (
    <section aria-labelledby="judul-pesan" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 md:p-5">
      <h2 id="judul-pesan" className="text-h3 font-semibold">
        Pesan dalam pesanan
      </h2>
      {dispute.order_messages.length === 0 ? (
        <p className="text-sm text-muted-foreground">Tidak ada pesan di pesanan ini.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {dispute.order_messages.map((m) => (
            <li key={m.id} className="flex flex-col gap-1 rounded-md bg-muted p-3">
              <p className="text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">{label(m.sender_role)}</span>
                {" · "}
                <time dateTime={m.created_at}>{formatTanggalJam(m.created_at)}</time>
              </p>
              <p className="text-sm break-words whitespace-pre-line">{m.content}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------
// Putusan
// ---------------------------------------------------------------------------

const NOTE_MAX = 2000
const NOTE_COUNTER_FROM = 1600
const DECISIONS: DisputeDecision[] = ["RELEASE", "PARTIAL", "REFUND"]
const RESOLVED_DECISION: Partial<Record<DisputeStatus, DisputeDecision>> = {
  RESOLVED_RELEASE: "RELEASE",
  RESOLVED_PARTIAL: "PARTIAL",
  RESOLVED_REFUND: "REFUND",
}

/** Ringkasan dampak uang (usulan D335): angka pasti dari rumus D133, bukan perkiraan. */
function ImpactSummary({ impact }: { impact: DisputeImpact }) {
  return (
    <dl className="flex flex-col gap-2 text-sm">
      <ImpactRow term="Ke pelanggan" amount={impact.toClient} />
      <ImpactRow term="Ke penyedia" amount={impact.toProvider} />
      <ImpactRow term="Komisi platform" amount={impact.platformFee} />
    </dl>
  )
}

function ImpactRow({ term, amount }: { term: string; amount: number }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground">{term}</dt>
      <dd>
        <MoneyText amount={amount} className="font-semibold" />
      </dd>
    </div>
  )
}

function DecisionPanel({ dispute }: { dispute: DisputeDetail }) {
  const review = useReviewDispute()
  const resolved = RESOLVED_DECISION[dispute.status]

  if (resolved) {
    const impact = disputeImpact(dispute.order, resolved, dispute.refund_amount ?? undefined)
    return (
      <div className="flex flex-col gap-4">
        <p className="font-medium">{DISPUTE_DECISION_LABEL[resolved]}</p>
        {impact && <ImpactSummary impact={impact} />}
        {dispute.resolved_at && <p className="text-sm text-muted-foreground">{`Diputus ${formatTanggalJam(dispute.resolved_at)}`}</p>}
      </div>
    )
  }

  if (dispute.status === "OPEN") {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">Mulai tinjau supaya kedua pihak tahu komplain sedang diperiksa. Putusan bisa diambil setelahnya.</p>
        <Button icon={ACTION_ICON.periksa}
          className="self-start"
          size="sm"
          loading={review.isPending}
          onClick={() =>
            review.mutateAsync([dispute.id]).then(
              () => toast.success("Komplain mulai ditinjau"),
              (err: unknown) => toast.error(getErrorMessage(err instanceof ApiError ? err.code : null)),
            )
          }
        >
          {review.isPending ? "Memulai…" : "Mulai tinjau"}
        </Button>
      </div>
    )
  }

  if (dispute.status !== "UNDER_REVIEW") return <p className="text-sm text-muted-foreground">Komplain ini sudah ditutup.</p>
  return <ResolveForm dispute={dispute} />
}

/** Formulir putusan di tempat (D263), lalu AlertDialog dengan ringkasan dampak yang sama (usulan D338). */
function ResolveForm({ dispute }: { dispute: DisputeDetail }) {
  const resolve = useResolveDispute()
  const [decision, setDecision] = useState<DisputeDecision | null>(null)
  const [amount, setAmount] = useState("")
  const [note, setNote] = useState("")
  const [errors, setErrors] = useState<{ decision?: string; amount?: string; note?: string }>({})
  const [confirming, setConfirming] = useState<PendingDecision | null>(null)
  const amountRef = useRef<HTMLInputElement>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const ids = { decision: useId(), amount: useId(), amountHint: useId(), amountErr: useId(), note: useId(), noteCounter: useId(), noteErr: useId() }

  const total = dispute.order.total_amount
  const refund = decision === "PARTIAL" ? amountOf(amount) : undefined
  const impact = decision ? disputeImpact(dispute.order, decision, refund) : null

  function validate() {
    const next: typeof errors = {}
    if (!decision) next.decision = "Pilih putusan"
    if (decision === "PARTIAL" && !impact) next.amount = `Isi nominal di atas Rp0 dan di bawah ${formatRupiah(total)}`
    if (!note.trim()) next.note = "Tulis catatan putusan untuk kedua pihak"
    setErrors(next)
    if (next.decision) document.getElementsByName("putusan-komplain")[0]?.focus()
    else if (next.amount) amountRef.current?.focus()
    else if (next.note) noteRef.current?.focus()
    return Object.keys(next).length === 0
  }

  function submit() {
    if (!validate() || !decision || !impact) return
    const resolution_note = note.trim()
    const body: ResolveDisputeBody =
      decision === "PARTIAL" ? { decision, resolution_note, refund_amount: refund! } : { decision, resolution_note }
    setConfirming({
      title: `${DISPUTE_DECISION_LABEL[decision]}?`,
      description: (
        <>
          <p>Putusan langsung menggerakkan dana dan tidak bisa diubah. Kedua pihak menerima catatanmu.</p>
          <ImpactSummary impact={impact} />
        </>
      ),
      confirmLabel: "Putuskan",
      pendingLabel: "Memutuskan…",
      destructive: decision !== "RELEASE",
      run: async () => {
        await resolve.mutateAsync([dispute.id, body])
        toast.success("Komplain diputus")
      },
    })
  }

  const busy = resolve.isPending
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <fieldset className="flex flex-col gap-2" aria-describedby={errors.decision ? ids.decision : undefined}>
        <legend className="mb-2 text-sm font-medium">Putusan</legend>
        <ChoiceList>
          {DECISIONS.map((value) => (
            <ChoiceRow
              key={value}
              type="radio"
              name="putusan-komplain"
              value={value}
              checked={decision === value}
              onChange={() => {
                setDecision(value)
                setErrors((x) => ({ ...x, decision: undefined, amount: undefined }))
                if (value === "PARTIAL") requestAnimationFrame(() => amountRef.current?.focus())
              }}
              title={DISPUTE_DECISION_LABEL[value]}
            />
          ))}
        </ChoiceList>
        {errors.decision && (
          <p id={ids.decision} className="text-sm font-medium text-destructive">
            {errors.decision}
          </p>
        )}
      </fieldset>

      {decision === "PARTIAL" && (
        <div className="flex flex-col gap-2">
          <Label htmlFor={ids.amount}>Dikembalikan ke pelanggan</Label>
          <Input
            ref={amountRef}
            id={ids.amount}
            name="refund_amount"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            className="tabular-nums"
            placeholder="Rp40.000…"
            disabled={busy}
            value={amount ? formatRupiah(amountOf(amount)) : ""}
            onChange={(e) => {
              setAmount(digitsOnly(e.target.value))
              setErrors((x) => ({ ...x, amount: undefined }))
            }}
            aria-invalid={errors.amount ? true : undefined}
            aria-describedby={[ids.amountHint, errors.amount ? ids.amountErr : null].filter(Boolean).join(" ")}
          />
          <p id={ids.amountHint} className="text-sm text-muted-foreground">{`Di bawah total ${formatRupiah(total)}.`}</p>
          {errors.amount && (
            <p id={ids.amountErr} className="text-sm font-medium text-destructive">
              {errors.amount}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor={ids.note}>Catatan putusan</Label>
        <Textarea
          ref={noteRef}
          id={ids.note}
          name="resolution_note"
          rows={4}
          autoComplete="off"
          maxLength={NOTE_MAX}
          value={note}
          disabled={busy}
          aria-invalid={errors.note ? true : undefined}
          aria-describedby={[note.length >= NOTE_COUNTER_FROM ? ids.noteCounter : null, errors.note ? ids.noteErr : null].filter(Boolean).join(" ") || undefined}
          onChange={(e) => {
            setNote(e.target.value)
            if (e.target.value.trim()) setErrors((x) => ({ ...x, note: undefined }))
          }}
        />
        {note.length >= NOTE_COUNTER_FROM && (
          <p id={ids.noteCounter} className="text-xs text-muted-foreground tabular-nums">
            {formatAngka(note.length)}/{formatAngka(NOTE_MAX)}
          </p>
        )}
        {errors.note && (
          <p id={ids.noteErr} className="text-sm font-medium text-destructive">
            {errors.note}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-md bg-muted p-3" aria-live="polite">
        <p className="text-sm font-semibold">Dampak dana</p>
        {impact ? (
          <ImpactSummary impact={impact} />
        ) : (
          <p className="text-sm text-muted-foreground">
            {decision === "PARTIAL" ? "Isi nominal untuk melihat pembagian dana." : "Pilih putusan untuk melihat pembagian dana."}
          </p>
        )}
      </div>

      <Button icon={ACTION_ICON.putuskan} type="submit" disabled={busy} className="self-start">
        Putuskan
      </Button>
      <DecisionDialog decision={confirming} onClose={() => setConfirming(null)} />
    </form>
  )
}
