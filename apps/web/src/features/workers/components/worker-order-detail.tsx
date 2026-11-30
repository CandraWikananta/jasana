"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"
import { toast } from "sonner"
import { ErrorState } from "@/components/shared/error-state"
import { NotFoundView } from "@/components/shared/not-found-view"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { useMe } from "@/features/auth/queries"
import { OrderDetail, OrderDetailSkeleton } from "@/features/orders/components/order-detail"
import { getWorkerViewer } from "@/features/orders/order-actions"
import { detailPollInterval } from "@/features/orders/order-timing"
import { useOrder } from "@/features/orders/queries"
import { useOrderNow } from "@/features/orders/use-order-now"
import { ApiError, isNotFound } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import { ORDER_STATUS_META } from "@/lib/order-status"
import { joinOrderRoom, onSocketEvent, useRealtimeStatus } from "@/lib/socket"
import type { Me } from "@/types/api/auth"
import type { OrderDetail as Order } from "@/types/api/order"
import { useWorkerOfferActions } from "./use-worker-offer-actions"

/**
 * /pekerja/tugas/[id] (PRD Frontend 5.4): OrderDetail dengan penampil pekerja (usulan D321). Penanggung
 * jawab masuk room order; pendamping dan penerima tawaran ditolak room itu (socket.ts apps/api), jadi
 * detail mereka diambil ulang tiap 15 detik selama halaman aktif (usulan D320). Aksi lapangan menyusul
 * di W5c: tanpa handler, tidak dirender, dan dev memberi peringatan (D298).
 */
export function WorkerOrderDetail({ id }: { id: string }) {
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
  const { data: order, error, refetch } = useOrder(id, (query) => {
    const current = query.state.data
    const inRoom = current && me ? getWorkerViewer(current, me).isAssignee : false
    return detailPollInterval(current, inRoom ? realtime : "disconnected", new Date(), active.current)
  })
  const assignee = order && me ? getWorkerViewer(order, me).isAssignee : false

  useEffect(() => (assignee ? joinOrderRoom(id) : undefined), [id, assignee])

  // D298: toast hanya untuk perubahan pihak lain. Aktor WORKER di order ini selalu penampil sendiri.
  useEffect(
    () =>
      onSocketEvent("order:status_changed", (payload) => {
        if (payload.order_id !== id || payload.actor === "WORKER") return
        toast(`Status pesanan: ${ORDER_STATUS_META[payload.to_status].label}`)
      }),
    [id],
  )

  if (error && !order) {
    if (isNotFound(error)) return <NotFoundView title="Tugas tidak ditemukan" href="/pekerja/tugas" actionLabel="Ke daftar tugas" />
    // Tawaran yang sudah diambil pekerja lain atau sudah dilewati tidak lagi boleh dibaca.
    if (error instanceof ApiError && error.status === 403) {
      return (
        <NotFoundView
          title="Pesanan ini tidak lagi tersedia untukmu"
          description="Tawarannya mungkin sudah diambil pekerja lain, dilewati, atau penugasannya dipindahkan."
          href="/pekerja"
          actionLabel="Ke beranda pekerja"
        />
      )
    }
    return <ErrorState message={getErrorMessage(error instanceof ApiError ? error.code : null)} onRetry={() => void refetch()} />
  }
  if (!order || !me) return <OrderDetailSkeleton narrow />
  return <Loaded order={order} me={me} />
}

function Loaded({ order, me }: { order: Order; me: Me }) {
  const router = useRouter()
  const now = useOrderNow(order)
  const viewer = getWorkerViewer(order, me)
  const handlers = useWorkerOfferActions(order, { afterSkip: () => router.replace("/pekerja") })

  return (
    <OrderDetail
      order={order}
      viewer={viewer}
      self="WORKER"
      meId={me.id}
      now={now}
      handlers={handlers}
      workerPosition={null}
      back={{ href: "/pekerja/tugas", label: "Tugas" }}
      narrow
    />
  )
}
