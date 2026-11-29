"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { ErrorState } from "@/components/shared/error-state"
import { ForbiddenView } from "@/components/shared/forbidden-view"
import { NotFoundView } from "@/components/shared/not-found-view"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { useMe } from "@/features/auth/queries"
import { ApiError, isNotFound } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import { ORDER_STATUS_META } from "@/lib/order-status"
import { qk } from "@/lib/query-keys"
import { joinOrderRoom, onSocketEvent, useRealtimeStatus } from "@/lib/socket"
import type { OrderDetail as Order } from "@/types/api/order"
import { evidenceLeft as evidenceLeftOf } from "../evidence"
import { getOrderActions, getViewer, type OwnerActionId } from "../order-actions"
import { isOfferedTo } from "../order-candidates"
import { detailPollInterval } from "../order-timing"
import { useDispute, useOrder, useOrderOffers } from "../queries"
import { useOrderNow } from "../use-order-now"
import { DISPUTE_CARD_ID, DisputeForm, DisputeSummary, useEvidenceQueue } from "./dispute-card"
import { OrderDetail, OrderDetailSkeleton } from "./order-detail"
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
  const viewer = getViewer(order, me, { offered: isOfferedTo(offers.data, me.worker?.id) })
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
          order.dispute ? (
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
          )
        }
        workerPosition={null}
        back={{ href: "/usaha/pesanan", label: "Pesanan usaha" }}
      />
      {dialog}
    </>
  )
}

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
