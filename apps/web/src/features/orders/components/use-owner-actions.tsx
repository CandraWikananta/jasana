"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import { qk } from "@/lib/query-keys"
import type { Me } from "@/types/api/auth"
import type { OrderDetail } from "@/types/api/order"
import type { OwnerActionId } from "../order-actions"
import { useAcceptOrder, useCancelOrder, useRejectOrder } from "../queries"
import { AssignDialog, type AssignMode } from "./assign-dialog"

/** Aksi pemilik yang sama di detail pesanan dan kartu dashboard. Komplain hanya di detail (butuh kartunya). */
export type OwnerCoreActionId = Exclude<OwnerActionId, "open_dispute" | "add_evidence">

/**
 * Matriks 6 untuk aksi pemilik: 409 dan 403 berarti order sudah berubah, jadi pesan tampil sebagai toast
 * lalu semua yang terkait diambil ulang (403 juga /auth/me, kapabilitas di token bisa basi). Selain itu
 * pesannya dikembalikan supaya dialog konfirmasi menampilkannya.
 */
export function useOwnerActionError(orderId: string) {
  const client = useQueryClient()
  return (err: unknown): string | void => {
    const code = err instanceof ApiError ? err.code : null
    if (err instanceof ApiError && (err.status === 409 || err.status === 403)) {
      toast(getErrorMessage(code))
      void client.invalidateQueries({ queryKey: qk.orders.detail(orderId) })
      void client.invalidateQueries({ queryKey: qk.orders.history(orderId) })
      void client.invalidateQueries({ queryKey: qk.orders.lists })
      void client.invalidateQueries({ queryKey: qk.orders.offers(orderId) })
      if (err.status === 403) void client.invalidateQueries({ queryKey: qk.me })
      return
    }
    return getErrorMessage(code)
  }
}

/**
 * Handler aksi pemilik beserta dialog penugasannya. Dialog dibuka per status: kalau status order berubah
 * (socket atau polling), dialognya tertutup sendiri, pola formulir komplain W3.
 */
export function useOwnerActions(order: OrderDetail, me: Me) {
  const [dialog, setDialog] = useState<{ mode: AssignMode; status: OrderDetail["status"]; openedAt: number } | null>(null)
  const accept = useAcceptOrder(order.id)
  const reject = useRejectOrder(order.id)
  const cancel = useCancelOrder(order.id)
  const handleError = useOwnerActionError(order.id)
  const open = dialog !== null && dialog.status === order.status

  async function run(work: () => Promise<unknown>, done: string): Promise<string | void> {
    try {
      await work()
      toast.success(done)
    } catch (err) {
      return handleError(err)
    }
  }

  // Aksi tanpa dialog konfirmasi: pesan galat jadi toast, karena tidak ada tempat lain untuk menampilkannya.
  async function runNoDialog(work: () => Promise<unknown>, done: string): Promise<void> {
    const message = await run(work, done)
    if (message) toast.error(message)
  }

  const openDialog = (mode: AssignMode) => async () => setDialog({ mode, status: order.status, openedAt: Date.now() })

  const handlers: Record<OwnerCoreActionId, () => Promise<string | void>> = {
    // Usulan D310: INDIVIDUAL tanpa pemilih pekerja; penanggung jawabnya selalu dirinya sendiri.
    accept:
      order.provider.provider_type === "INDIVIDUAL"
        ? () =>
            me.worker
              ? runNoDialog(() => accept.mutateAsync({ assigned_worker_id: me.worker!.id }), "Pesanan diterima")
              : Promise.resolve(void toast.error(getErrorMessage(null)))
        : openDialog("accept"),
    // Klaim sebagai penerima tawaran (D237, usulan D308): body kosong, server memakai baris tawarannya.
    claim: () => runNoDialog(() => accept.mutateAsync({}), "Pesanan diambil. Kamu penanggung jawabnya."),
    reject: () => run(() => reject.mutateAsync(undefined), "Pesanan ditolak"),
    reassign: openDialog("reassign"),
    edit_crew: openDialog("crew"),
    cancel: () => run(() => cancel.mutateAsync(), "Pesanan dibatalkan"),
  }

  const dialogElement = dialog && (
    // Kunci baru setiap kali dibuka: pilihan dan pesan galat dialog sebelumnya tidak terbawa.
    <AssignDialog
      key={dialog.openedAt}
      order={order}
      mode={dialog.mode}
      open={open}
      onOpenChange={(next) => !next && setDialog(null)}
      onDone={(message) => toast.success(message)}
      onStale={(err) => void handleError(err)}
    />
  )

  return { handlers, dialog: dialogElement }
}
