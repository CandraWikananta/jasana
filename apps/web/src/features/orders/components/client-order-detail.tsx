"use client"

import { useQueryClient } from "@tanstack/react-query"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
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
import type { PaymentReturn } from "../order-banner"
import { detailPollInterval } from "../order-timing"
import { useCancelOrder, useOrder, useRenewPayment, useRenewVerificationCode, useVerificationCode } from "../queries"
import { useOrderNow } from "../use-order-now"
import { OrderDetail, OrderDetailSkeleton } from "./order-detail"
import { VerificationCodeDisplay } from "./verification-code-display"

/** Penanda kembali dari halaman invoice (usulan D287), ditulis ke riwayat browser sebelum pergi. */
const PAY_PARAM = "bayar"
/** PRD Frontend 5.5: menunggu PAID paling lama 2 menit, lalu "belum terkonfirmasi". */
const PAYMENT_WAIT_MS = 120_000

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
  // Ref: dibaca refetchInterval, yang dibuat sebelum usePaymentReturn tahu statusnya.
  const paymentWaiting = useRef(false)
  const { data: order, error, refetch } = useOrder(id, (query) =>
    detailPollInterval(query.state.data, realtime, new Date(), active.current, paymentWaiting.current),
  )
  const now = useOrderNow(order)
  const position = useWorkerPosition(id, order?.status === "ON_THE_WAY")
  const payment = usePaymentReturn(order)
  useEffect(() => {
    paymentWaiting.current = payment === "waiting"
    // Interval baru dihitung ulang setelah fetch berikutnya, jadi ambil sekali sekarang: sekaligus
    // status terbaru tepat saat kembali dari halaman invoice.
    if (payment === "waiting") void refetch()
  }, [payment, refetch])
  const cancel = useCancelOrder(id)
  const renewPayment = useRenewPayment(id)
  const renewCode = useRenewVerificationCode(id)
  const viewer = order && me ? getViewer(order, me) : null
  const verification = useVerificationCode(id, viewer?.isClient === true && order?.status === "AWAITING_VERIFICATION")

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

  // Matriks 6: 409 (dan 429 kode terkunci) berarti kondisi sudah berubah, tampil sebagai pesan biasa
  // lalu refetch. 403: token bisa memuat kapabilitas lama, jadi /auth/me ikut diambil ulang. Selain itu
  // pesannya dikembalikan: aksi berdialog menampilkannya di dialog, aksi tanpa dialog lewat toast.
  function handleActionError(err: unknown): string | void {
    const code = err instanceof ApiError ? err.code : null
    if (err instanceof ApiError && (err.status === 409 || err.status === 403 || code === "VERIFICATION_LOCKED")) {
      toast(getErrorMessage(code))
      void client.invalidateQueries({ queryKey: qk.orders.detail(id) })
      void client.invalidateQueries({ queryKey: qk.orders.history(id) })
      void client.invalidateQueries({ queryKey: qk.orders.verification(id) })
      if (err.status === 403) void client.invalidateQueries({ queryKey: qk.me })
      return
    }
    return getErrorMessage(code)
  }

  async function runCancel(): Promise<string | void> {
    try {
      await cancel.mutateAsync()
      toast.success("Pesanan dibatalkan")
    } catch (err) {
      return handleActionError(err)
    }
  }

  // Usulan D286: POST selalu, server yang memutuskan invoice lama atau baru. Penanda ditulis ke entri
  // riwayat ini sebelum pergi, supaya tombol Kembali dari Xendit mendarat di keadaan menunggu.
  async function runPay(): Promise<void> {
    try {
      const { invoice_url } = await renewPayment.mutateAsync()
      if (!invoice_url) return void toast.error(getErrorMessage(null))
      const url = new URL(window.location.href)
      url.searchParams.set(PAY_PARAM, "1")
      window.history.replaceState(window.history.state, "", url)
      window.location.assign(invoice_url)
    } catch (err) {
      const message = handleActionError(err)
      if (message) toast.error(message)
    }
  }

  async function runRequestCode(): Promise<void> {
    try {
      await renewCode.mutateAsync()
      toast.success("Kode baru sudah dibuat")
    } catch (err) {
      const message = handleActionError(err)
      if (message) toast.error(message)
    }
  }

  return (
    <OrderDetail
      order={order}
      viewer={viewer!}
      self="CLIENT"
      meId={me.id}
      now={now}
      handlers={{ cancel: runCancel, pay: runPay, request_new_code: runRequestCode }}
      ctx={{ verification: verification.data, paymentReturned: payment !== null, payment }}
      afterBanner={
        viewer!.isClient && order.status === "AWAITING_VERIFICATION" ? (
          <VerificationCodeDisplay
            verification={verification.data}
            loading={verification.isPending}
            failed={verification.isError}
            onRetry={() => void verification.refetch()}
            now={now}
          />
        ) : undefined
      }
      workerPosition={position}
      back={{ href: "/pesanan", label: "Pesanan saya" }}
    />
  )
}

/**
 * Usulan D287: `?bayar=1` di order ACCEPTED berarti baru kembali dari halaman invoice. Dua menit
 * pertama menunggu PAID (polling 5 detik), sesudahnya "belum terkonfirmasi". Waktunya dihitung sejak
 * halaman dibuka, karena ini lama menunggu di UI, bukan batas waktu server. Begitu status bukan lagi
 * ACCEPTED, penanda dibuang dari URL.
 */
function usePaymentReturn(order: Order | undefined): PaymentReturn | null {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const marked = params.get(PAY_PARAM) === "1"
  const status = order?.status
  const [expired, setExpired] = useState(false)

  useEffect(() => {
    if (!marked || status !== "ACCEPTED") return
    const timer = setTimeout(() => setExpired(true), PAYMENT_WAIT_MS)
    return () => clearTimeout(timer)
  }, [marked, status])

  useEffect(() => {
    if (!marked || status === undefined || status === "ACCEPTED") return
    const q = new URLSearchParams(params.toString())
    q.delete(PAY_PARAM)
    const rest = q.toString()
    router.replace(rest ? `${pathname}?${rest}` : pathname, { scroll: false })
  }, [marked, status, params, pathname, router])

  if (!marked || status !== "ACCEPTED") return null
  return expired ? "unconfirmed" : "waiting"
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
