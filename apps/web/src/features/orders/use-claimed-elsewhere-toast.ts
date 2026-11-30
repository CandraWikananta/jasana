"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"
import { toast } from "sonner"
import { qk } from "@/lib/query-keys"
import { onSocketEvent } from "@/lib/socket"

/** Aksi tab ini sendiri dalam rentang ini tidak diberi toast. */
const OWN_ACTION_WINDOW_MS = 15_000

/**
 * Matriks 2.1: kartu tawaran yang diambil pihak lain hilang dengan toast "Pesanan sudah diambil". Kartunya
 * sendiri hilang karena daftar diambil ulang (socket-events.ts); hook ini hanya memberi tahu alasannya.
 * Dipakai dashboard usaha (W5a) dan beranda pekerja (W5b).
 */
export function useClaimedElsewhereToast() {
  const client = useQueryClient()
  useEffect(
    () =>
      onSocketEvent("order:offer_closed", (payload) => {
        if (payload.reason !== "CLAIMED") return
        const since = Date.now() - OWN_ACTION_WINDOW_MS
        const mine = client
          .getMutationCache()
          .findAll({ mutationKey: qk.orders.action(payload.order_id) })
          .some((m) => m.state.submittedAt >= since)
        if (!mine) toast("Pesanan sudah diambil")
      }),
    [client],
  )
}
