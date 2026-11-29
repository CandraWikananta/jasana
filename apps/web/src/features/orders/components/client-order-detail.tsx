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
import { getViewer } from "../order-actions"
import { detailPollInterval } from "../order-timing"
import { useCancelOrder, useOrder } from "../queries"
import { useOrderNow } from "../use-order-now"
import { OrderDetail, OrderDetailSkeleton } from "./order-detail"

/**
 * /pesanan/[id] untuk penampil client. ResetOnLeave (pola H149): Cache Components menyimpan halaman
 * yang ditinggalkan tetap terpasang, jadi saat kembali seluruh state dibuang, termasuk dialog batal
 * yang masih terbuka. Room order, pendengar socket, polling, dan timer hidup di efek, sehingga
 * berhenti saat halaman disembunyikan dan tidak ada toast pesanan ini di halaman lain.
 */
export function ClientOrderDetail({ id }: { id: string }) {
  return (
    <ResetOnLeave>
      <Detail id={id} />
    </ResetOnLeave>
  )
}

function Detail({ id }: { id: string }) {
  const client = useQueryClient()
  const realtime = useRealtimeStatus()
  // Ref, bukan state: dibaca refetchInterval saat menjadwalkan polling berikutnya.
  const active = useRef(false)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])

  const { data: me } = useMe()
  const { data: order, error, refetch } = useOrder(id, (query) =>
    detailPollInterval(query.state.data, realtime, new Date(), active.current),
  )
  const now = useOrderNow(order)
  const position = useWorkerPosition(id, order?.status === "ON_THE_WAY")
  const cancel = useCancelOrder(id)

  useEffect(() => joinOrderRoom(id), [id])

  // Usulan D284: hanya perubahan pihak lain. Mutasi milik tab ini sedang berjalan, atau cache sudah
  // berstatus sama (respons aksi sendiri datang duluan), berarti bukan kabar baru.
  useEffect(() => {
    const offStatus = onSocketEvent("order:status_changed", (payload) => {
      if (payload.order_id !== id) return
      if (client.isMutating({ mutationKey: qk.orders.action(id) }) > 0) return
      if (client.getQueryData<Order>(qk.orders.detail(id))?.status === payload.to_status) return
      toast(`Status pesanan: ${ORDER_STATUS_META[payload.to_status].label}`)
    })
    const offAssignment = onSocketEvent("order:assignment_changed", (payload) => {
      if (payload.order_id === id) toast("Penanggung jawab pesananmu diganti")
    })
    return () => {
      offStatus()
      offAssignment()
    }
  }, [client, id])

  if (error && !order) {
    if (isNotFound(error)) return <NotFoundView title="Pesanan tidak ditemukan" href="/pesanan" actionLabel="Ke pesanan saya" />
    if (error instanceof ApiError && error.status === 403) return <ForbiddenView />
    return <ErrorState message={getErrorMessage(error instanceof ApiError ? error.code : null)} onRetry={() => void refetch()} />
  }
  if (!order || !me) return <OrderDetailSkeleton />

  // Matriks 6: 409 berarti kondisi sudah berubah, tampil sebagai pesan biasa lalu refetch. 403: token
  // bisa memuat kapabilitas lama, jadi /auth/me ikut diambil ulang. Selain itu pesan tetap di dialog.
  async function runCancel(): Promise<string | void> {
    try {
      await cancel.mutateAsync()
      toast.success("Pesanan dibatalkan")
    } catch (err) {
      const code = err instanceof ApiError ? err.code : null
      if (err instanceof ApiError && (err.status === 409 || err.status === 403)) {
        toast(getErrorMessage(code))
        void client.invalidateQueries({ queryKey: qk.orders.detail(id) })
        void client.invalidateQueries({ queryKey: qk.orders.history(id) })
        if (err.status === 403) void client.invalidateQueries({ queryKey: qk.me })
        return
      }
      return getErrorMessage(code)
    }
  }

  return (
    <OrderDetail
      order={order}
      viewer={getViewer(order, me)}
      self="CLIENT"
      now={now}
      handlers={{ cancel: runCancel }}
      workerPosition={position}
      back={{ href: "/pesanan", label: "Pesanan saya" }}
    />
  )
}

/** Posisi penanggung jawab dari `order:location_update` (D112, hanya relay). Dibuang di luar ON_THE_WAY. */
function useWorkerPosition(orderId: string, enabled: boolean) {
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null)
  useEffect(() => {
    if (!enabled) return
    return onSocketEvent("order:location_update", (payload) => {
      if (payload.order_id === orderId) setPosition({ lat: payload.latitude, lng: payload.longitude })
    })
  }, [orderId, enabled])
  return enabled ? position : null
}
