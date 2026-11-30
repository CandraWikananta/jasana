"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import { checkIn, runFieldStep, verifyOrder } from "@/features/orders/api"
import type { FieldActionId } from "@/features/orders/order-actions"
import { useFieldAction } from "@/features/orders/queries"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage, getSelfWorkerErrorMessage } from "@/lib/error-messages"
import { getCurrentPoint } from "@/lib/geo"
import { qk } from "@/lib/query-keys"
import type { OrderDetail } from "@/types/api/order"
import { describeCheckInError, describeGeoError, describeVerifyError, type FieldNotice } from "../field-errors"

/**
 * Handler aksi lapangan penanggung jawab (Matriks 2.3 sampai 2.7). 409 dan 403 berarti order sudah berubah
 * atau penugasan dipindah: toast lalu ambil ulang (Matriks 6, pola useWorkerOfferActions). Hasil check-in
 * dan galat kode tidak memakai toast: keduanya kartu yang bertahan di bawah banner sampai percobaan
 * berikutnya (usulan D324, D329), karena pekerja di lapangan perlu membacanya lagi.
 */
export function useWorkerFieldActions(order: OrderDetail) {
  const client = useQueryClient()
  const mutation = useFieldAction(order.id)
  const [checkInNotice, setCheckInNotice] = useState<FieldNotice | null>(null)
  const [code, setCode] = useState("")
  const [codeError, setCodeError] = useState<string | null>(null)

  /** true kalau galatnya sudah ditangani sebagai perubahan order. */
  function orderChanged(err: unknown): boolean {
    if (!(err instanceof ApiError) || (err.status !== 409 && err.status !== 403)) return false
    toast(getErrorMessage(err.code))
    void client.invalidateQueries({ queryKey: qk.orders.detail(order.id) })
    void client.invalidateQueries({ queryKey: qk.worker.orders })
    if (err.status === 403) void client.invalidateQueries({ queryKey: qk.me })
    return true
  }

  async function step(run: () => Promise<OrderDetail>, done: string) {
    try {
      await mutation.mutateAsync(run)
      toast.success(done)
    } catch (err) {
      if (!orderChanged(err)) toast.error(getSelfWorkerErrorMessage(err instanceof ApiError ? err.code : null))
    }
  }

  const handlers: Record<FieldActionId, () => Promise<string | void>> = {
    depart: () => step(() => runFieldStep(order.id, "depart"), "Kamu dalam perjalanan. Posisimu dibagikan ke pelanggan."),
    // Aturan web 11: titik GPS saat tombol ditekan (maximumAge bawaan 0), jarak dihitung server.
    check_in: async () => {
      setCheckInNotice(null)
      let point: Awaited<ReturnType<typeof getCurrentPoint>>
      try {
        point = await getCurrentPoint()
      } catch (err) {
        setCheckInNotice(describeGeoError(err))
        return
      }
      try {
        await mutation.mutateAsync(() =>
          checkIn(order.id, { latitude: point.lat, longitude: point.lng, accuracy_meters: Number.isFinite(point.accuracy) ? point.accuracy : null }),
        )
        toast.success("Kamu sudah tiba di lokasi")
      } catch (err) {
        if (!orderChanged(err)) setCheckInNotice(describeCheckInError(err, point.accuracy))
      }
    },
    start: () => step(() => runFieldStep(order.id, "start"), "Pekerjaan dimulai"),
    finish: async () => {
      try {
        await mutation.mutateAsync(() => runFieldStep(order.id, "finish"))
        toast.success("Pekerjaan ditandai selesai. Minta kode verifikasi ke pelanggan.")
      } catch (err) {
        // Dialog konfirmasi menampilkan kalimat yang dikembalikan.
        if (!orderChanged(err)) return getSelfWorkerErrorMessage(err instanceof ApiError ? err.code : null)
      }
    },
    verify: async () => {
      if (!/^\d{6}$/.test(code)) {
        setCodeError("Masukkan 6 digit kode dari pelanggan.")
        return
      }
      setCodeError(null)
      try {
        await mutation.mutateAsync(() => verifyOrder(order.id, code))
        toast.success("Kode benar. Pesanan selesai.")
      } catch (err) {
        if (orderChanged(err)) return
        setCodeError(describeVerifyError(err))
        setCode("")
        // Percobaan terakhir atau kunci: verification_locked_until di order baru, input ikut terkunci.
        void client.invalidateQueries({ queryKey: qk.orders.detail(order.id) })
      }
    },
  }

  return { handlers, checkInNotice, code, setCode, codeError }
}
