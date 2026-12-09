"use client"

import { useQueryClient } from "@tanstack/react-query"
import type { OrderStatus } from "@jasana/shared"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { ErrorState } from "@/components/shared/error-state"
import { ForbiddenView } from "@/components/shared/forbidden-view"
import { NotFoundView } from "@/components/shared/not-found-view"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { Button } from "@/components/ui/button"
import { useMe } from "@/features/auth/queries"
import { ApiError, isNotFound } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import { ORDER_STATUS_META } from "@/lib/order-status"
import { qk } from "@/lib/query-keys"
import { joinOrderRoom, onSocketEvent, useRealtimeStatus } from "@/lib/socket"
import type { OrderDetail as Order } from "@/types/api/order"
import { evidenceLeft as evidenceLeftOf } from "../evidence"
import { getOrderActions, getOwnerViewer, getViewer, type OwnerActionId } from "../order-actions"
import { isOfferedTo } from "../order-candidates"
import { detailPollInterval } from "../order-timing"
import { useDispute, useOrder, useOrderOffers } from "../queries"
import { useOrderNow } from "../use-order-now"
import { useWorkerPosition } from "../use-worker-position"
import { DISPUTE_CARD_ID, DisputeForm, DisputeSummary, useEvidenceQueue } from "./dispute-card"
import { OrderDetail, OrderDetailSkeleton } from "./order-detail"
import { CustomerReviewCard } from "./review-card"
import { useOwnerActions } from "./use-owner-actions"

/**
 * /usaha/pesanan/[id] untuk penampil pemilik (W5a). Pola ClientOrderDetail: ResetOnLeave membuang dialog,
 * formulir komplain, dan sheet saat halaman ditinggal (pola D284); room, socket, dan polling hidup di efek.
 */
export function OwnerOrderDetail({ id }: { id: string }) {
  return (
    <ResetOnLeave>
      <Detail id={id} />
    </ResetOnLeave>
  )
}

function Detail({ id }: { id: string }) {
  const realtime = useRealtimeStatus()
  const active = useRef(false)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])

  const { data: me } = useMe()
  const { data: order, error, refetch } = useOrder(id, (query) => detailPollInterval(query.state.data, realtime, new Date(), active.current, false))

  useEffect(() => joinOrderRoom(id), [id])

  // D298: toast hanya untuk perubahan pihak lain. Aktor PROVIDER selalu pemilik (tab ini atau tab lain).
  // Ganti penanggung jawab hanya dilakukan pemilik, jadi event-nya tidak perlu toast di sini.
  useEffect(
    () =>
      onSocketEvent("order:status_changed", (payload) => {
        if (payload.order_id !== id || payload.actor === "PROVIDER") return
        toast(`Status pesanan: ${ORDER_STATUS_META[payload.to_status].label}`)
      }),
    [id],
  )

  if (error && !order) {
    if (isNotFound(error)) return <NotFoundView title="Pesanan tidak ditemukan" href="/usaha/pesanan" actionLabel="Ke pesanan usaha" />
    if (error instanceof ApiError && error.status === 403) return <ForbiddenView />
    return <ErrorState message={getErrorMessage(error instanceof ApiError ? error.code : null)} onRetry={() => void refetch()} />
  }
  if (!order || !me) return <OrderDetailSkeleton />
  return <Loaded order={order} me={me} />
}

function Loaded({ order, me }: { order: Order; me: NonNullable<ReturnType<typeof useMe>["data"]> }) {
  const client = useQueryClient()
  const now = useOrderNow(order)
  const offerOpen = order.status === "PENDING_ACCEPTANCE" && order.booking_mode === "AVAILABLE_NOW"
  // Usulan D308: pemilik yang juga pekerja ditawari kalau namanya ada di daftar penerima yang masih terbuka.
  const offers = useOrderOffers(order.id, offerOpen && me.worker !== null)
  const offerHint = { offered: isOfferedTo(offers.data, me.worker?.id) }
  // Usulan D328 (H189): aksi lapangan pemilik yang juga penanggung jawab hanya di area pekerja.
  const viewer = getOwnerViewer(order, me, offerHint)
  const selfAssigned = getViewer(order, me, offerHint).isAssignee && FIELD_STATUSES.has(order.status)
  // Usulan D326: room order sudah di-join, jadi penanda penanggung jawab ikut tampil di peta usaha.
  const position = useWorkerPosition(order.id, order.status === "ON_THE_WAY")
  const { handlers: core, dialog } = useOwnerActions(order, me)

  const [disputeFormFor, setDisputeFormFor] = useState<Order["status"] | null>(null)
  const [addingFor, setAddingFor] = useState<Order["status"] | null>(null)
  const disputeFormOpen = disputeFormFor !== null && disputeFormFor === order.status
  const addingEvidence = addingFor !== null && addingFor === order.status
  const addInput = useRef<HTMLInputElement>(null)
  const disputeId = order.dispute?.id
  const dispute = useDispute(disputeId)
  const refetchDispute = dispute.refetch
  const disputeStatus = order.dispute?.status
  useEffect(() => {
    if (disputeStatus) void refetchDispute()
  }, [disputeStatus, refetchDispute])
  const queue = useEvidenceQueue(() => {
    void client.invalidateQueries({ queryKey: qk.orders.detail(order.id) })
    if (disputeId) void client.invalidateQueries({ queryKey: qk.disputes.detail(disputeId) })
  })

  const evidenceLeft = dispute.data ? evidenceLeftOf(dispute.data, me.id) : undefined
  const ctx = { evidenceLeft }
  const offered = new Set(getOrderActions(order, viewer, now, ctx).filter((a) => a.enabled).map((a) => a.id))

  // Bertipe Record atas OWNER_ACTION_IDS: aksi pemilik yang terlewat gagal di typecheck (pola usulan D300).
  const handlers: Record<OwnerActionId, () => Promise<string | void>> = {
    ...core,
    open_dispute: async () => {
      setDisputeFormFor(order.status)
      focusCard(DISPUTE_CARD_ID, () => document.getElementsByName("kategori-komplain")[0])
    },
    add_evidence: async () => {
      setAddingFor(order.status)
      focusCard(DISPUTE_CARD_ID, () => addInput.current)
    },
  }

  function disputeError(err: unknown): string | void {
    const code = err instanceof ApiError ? err.code : null
    if (err instanceof ApiError && (err.status === 409 || err.status === 403)) {
      toast(getErrorMessage(code))
      void client.invalidateQueries({ queryKey: qk.orders.detail(order.id) })
      if (disputeId) void client.invalidateQueries({ queryKey: qk.disputes.detail(disputeId) })
      return
    }
    return getErrorMessage(code)
  }

  return (
    <>
      <OrderDetail
        order={order}
        viewer={viewer}
        self="PROVIDER"
        meId={me.id}
        now={now}
        handlers={handlers}
        ctx={ctx}
        afterBanner={
          <>
            {selfAssigned && (
              <section aria-labelledby="judul-pj-sendiri" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
                <h2 id="judul-pj-sendiri" className="text-h3 font-semibold">
                  Kamu penanggung jawab pesanan ini
                </h2>
                <p className="text-sm text-muted-foreground">Langkah di lokasi, dari Berangkat sampai kode verifikasi, dikerjakan dari area pekerja.</p>
                <Button asChild variant="outline" className="self-start">
                  <Link href={`/pekerja/tugas/${order.id}`}>Buka di area pekerja</Link>
                </Button>
              </section>
            )}
            {order.dispute ? (
              <DisputeSummary
                dispute={dispute.data}
                loading={dispute.isPending}
                failed={dispute.isError}
                onRetry={() => void dispute.refetch()}
                meId={me.id}
                clientId={order.client_id}
                queue={queue}
                adding={addingEvidence && offered.has("add_evidence")}
                onDoneAdding={() => setAddingFor(null)}
                evidenceLeft={evidenceLeft}
                addRef={addInput}
              />
            ) : (
              disputeFormOpen &&
              offered.has("open_dispute") && (
                <DisputeForm orderId={order.id} side="PROVIDER" queue={queue} onCancel={() => setDisputeFormFor(null)} onError={disputeError} />
              )
            )}
            {order.review && <CustomerReviewCard orderId={order.id} review={order.review} />}
          </>
        }
        workerPosition={position}
        back={{ href: "/usaha/pesanan", label: "Pesanan usaha" }}
      />
      {dialog}
    </>
  )
}

/** Status yang punya langkah lapangan penanggung jawab (Matriks 2.3 sampai 2.7). */
const FIELD_STATUSES = new Set<OrderStatus>(["PAID", "ON_THE_WAY", "ARRIVED", "IN_PROGRESS", "AWAITING_VERIFICATION"])

/** Sama dengan ClientOrderDetail: gulir ke kartu lalu fokuskan isiannya, tanpa animasi kalau gerak dikurangi. */
function focusCard(cardId: string, target: () => HTMLElement | null | undefined) {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const card = document.getElementById(cardId)
      if (!card) return
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" })
      target()?.focus({ preventScroll: true })
    }),
  )
}
