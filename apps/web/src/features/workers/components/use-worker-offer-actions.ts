"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import type { WorkerActionId } from "@/features/orders/order-actions"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage, getSelfWorkerErrorMessage } from "@/lib/error-messages"
import { qk } from "@/lib/query-keys"
import type { OrderDetail } from "@/types/api/order"
import { useClaimOffer, useSkipOffer } from "../queries"

/**
 * Handler Ambil dan Lewati (Matriks 2.1) untuk kartu tawaran dan detail tugas. 409 dan 403 berarti
 * tawarannya sudah berubah (diambil pekerja lain, waktu habis, sudah dilewati): pesan jadi toast dan
 * daftar diambil ulang, sehingga kartunya hilang (Matriks 6). 403 juga memuat ulang /auth/me karena
 * keanggotaan di token bisa basi. Galat lain (pekerja sedang sibuk, penugasan dimatikan) memakai
 * kalimat sudut pandang pekerja.
 */
export function useWorkerOfferActions(order: OrderDetail, opts: { afterSkip?: () => void } = {}) {
  const client = useQueryClient()
  const router = useRouter()
  const claim = useClaimOffer(order.id)
  const skip = useSkipOffer(order.id)

  function fail(err: unknown) {
    const code = err instanceof ApiError ? err.code : null
    if (err instanceof ApiError && (err.status === 409 || err.status === 403)) {
      toast(getErrorMessage(code))
      void client.invalidateQueries({ queryKey: qk.worker.orders })
      void client.invalidateQueries({ queryKey: qk.orders.detail(order.id) })
      if (err.status === 403) {
        void client.invalidateQueries({ queryKey: qk.me })
        void client.invalidateQueries({ queryKey: qk.worker.me })
      }
      return
    }
    // Pekerja sedang sibuk atau penugasannya dimatikan: toggle dan daftar mungkin ikut berubah.
    if (err instanceof ApiError && err.status === 422) void client.invalidateQueries({ queryKey: qk.worker.me })
    toast.error(getSelfWorkerErrorMessage(code))
  }

  const handlers: Record<WorkerActionId, () => Promise<string | void>> = {
    claim: async () => {
      try {
        await claim.mutateAsync()
        toast.success("Pesanan diambil. Kamu penanggung jawabnya.")
        router.push(`/pekerja/tugas/${order.id}`)
      } catch (err) {
        fail(err)
      }
    },
    skip_offer: async () => {
      try {
        await skip.mutateAsync()
        toast("Tawaran dilewati")
        opts.afterSkip?.()
      } catch (err) {
        fail(err)
      }
    },
  }
  return handlers
}
