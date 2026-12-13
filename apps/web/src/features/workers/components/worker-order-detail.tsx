"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { ErrorState } from "@/components/shared/error-state"
import { NotFoundView } from "@/components/shared/not-found-view"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { FormAlert } from "@/features/auth/components/form-alert"
import { useMe } from "@/features/auth/queries"
import { OrderDetail, OrderDetailSkeleton } from "@/features/orders/components/order-detail"
import { getWorkerViewer } from "@/features/orders/order-actions"
import { detailPollInterval } from "@/features/orders/order-timing"
import { useOrder } from "@/features/orders/queries"
import { useOrderNow } from "@/features/orders/use-order-now"
import { ApiError, isNotFound } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import { ORDER_STATUS_META } from "@/lib/order-status"
import type { Point } from "@/lib/geo"
import { emitOrderLocation, joinOrderRoom, onSocketEvent, useRealtimeStatus } from "@/lib/socket"
import type { Me } from "@/types/api/auth"
import type { OrderDetail as Order } from "@/types/api/order"
import { shouldSendLocation, TRIP_POLICY, type SentLocation } from "../location-policy"
import { useWorkerFieldActions } from "./use-worker-field-actions"
import { useWorkerOfferActions } from "./use-worker-offer-actions"
import { VerificationCodeInput } from "./verification-code-input"

/**
 * /pekerja/tugas/[id] (PRD Frontend 5.4): OrderDetail dengan penampil pekerja (usulan D321). Penanggung
 * jawab masuk room order; pendamping dan penerima tawaran ditolak room itu (socket.ts apps/api), jadi
 * detail mereka diambil ulang tiap 15 detik selama halaman aktif (usulan D320). Aksi lapangan penanggung
 * jawab, kirim posisi selama ON_THE_WAY, dan input kode ada di sini saja (W5c, usulan D324 sampai D329).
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
    // 403 FORBIDDEN_ACTOR: bukan lagi peserta. Paling sering penanggung jawab lama yang membuka notifikasi
    // "Penanggung jawab diganti" (H238), selain tawaran yang sudah diambil pekerja lain atau dilewati.
    if (error instanceof ApiError && error.status === 403) {
      return (
        <NotFoundView
          title="Pesanan ini sudah bukan tugasmu"
          description="Pemilik usaha sudah mengganti penanggung jawabnya, atau tawarannya sudah diambil pekerja lain atau kamu lewati. Tugas yang masih milikmu ada di daftar Tugas."
          href="/pekerja/tugas"
          actionLabel="Ke daftar tugas"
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
  const offer = useWorkerOfferActions(order, { afterSkip: () => router.replace("/pekerja") })
  const field = useWorkerFieldActions(order)
  const position = useTripLocation(order.id, viewer.isAssignee && order.status === "ON_THE_WAY")
  const locked = order.verification_locked_until
  const lockedUntil = locked && now.getTime() < new Date(locked).getTime() ? locked : null

  return (
    <OrderDetail
      order={order}
      viewer={viewer}
      self="WORKER"
      meId={me.id}
      now={now}
      handlers={{ ...offer, ...field.handlers }}
      afterBanner={
        viewer.isAssignee && (
          <>
            {/* Usulan D407: hanya izin lokasi ditolak (dan browser tanpa geolokasi) yang tetap kartu berisi langkahnya; galat lain toast. */}
            {order.status === "ON_THE_WAY" && field.checkInNotice && (
              <FormAlert tone="destructive" title={field.checkInNotice.title}>
                {field.checkInNotice.lines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </FormAlert>
            )}
            {order.status === "AWAITING_VERIFICATION" && (
              <VerificationCodeInput
                value={field.code}
                onChange={field.setCode}
                onSubmit={() => void field.handlers.verify()}
                error={field.codeError}
                lockedUntil={lockedUntil}
                attemptsLeft={order.verification_attempts_left}
              />
            )}
          </>
        )
      }
      workerPosition={position}
      back={{ href: "/pekerja/tugas", label: "Tugas" }}
      narrow
    />
  )
}

/**
 * Posisi penanggung jawab selama ON_THE_WAY (D112, usulan D325): watchPosition sendiri, lepas dari toggle
 * ketersediaan, dikirim lewat socket saat pindah 30 m atau tiap 30 detik. Efek ini dibersihkan saat status
 * berubah atau halaman ditinggal (cacheComponents menjalankan cleanup, pola D284), jadi clearWatch pasti jalan.
 * Kembaliannya posisi sendiri untuk peta dan jarak perkiraan, tidak pernah dikirim ke REST (aturan web 11).
 */
function useTripLocation(orderId: string, enabled: boolean): Point | null {
  const [position, setPosition] = useState<Point | null>(null)
  useEffect(() => {
    if (!enabled || !("geolocation" in navigator)) return
    let last: SentLocation | null = null
    let latest: Point | null = null
    const consider = () => {
      if (!latest || !shouldSendLocation(last, latest, Date.now(), TRIP_POLICY)) return
      if (emitOrderLocation(orderId, latest.lat, latest.lng)) last = { at: latest, sentAt: Date.now() }
    }
    const watchId = navigator.geolocation.watchPosition(
      ({ coords }) => {
        latest = { lat: coords.latitude, lng: coords.longitude }
        setPosition(latest)
        consider()
      },
      // Izin ditolak atau sinyal hilang: client tetap melihat titik layanan; check-in membaca GPS sendiri.
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 10_000 },
    )
    // Diam di tempat tetap dikirim tiap 30 detik, supaya penanda client tidak terlihat basi.
    const timer = setInterval(consider, 10_000)
    return () => {
      navigator.geolocation.clearWatch(watchId)
      clearInterval(timer)
    }
  }, [orderId, enabled])
  return enabled ? position : null
}
