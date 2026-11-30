"use client"

import { OfferCardView } from "@/features/orders/components/offer-card"
import { useActionRunner } from "@/features/orders/components/order-action-bar"
import { getOrderActions, getWorkerViewer, type WorkerActionId } from "@/features/orders/order-actions"
import { useOrderNow } from "@/features/orders/use-order-now"
import type { Me } from "@/types/api/auth"
import type { OrderDetail } from "@/types/api/order"
import type { MyMembership } from "@/types/api/worker"
import { useLivePosition } from "../live-location"
import { offerDistance } from "../location-policy"
import { useWorkerOfferActions } from "./use-worker-offer-actions"

/**
 * OfferCard sisi pekerja (PRD Frontend 5.6, DS 1.3b): Ambil varian `now` dan Lewati outline, keduanya `lg`.
 * Tombol dari getOrderActions dengan sudut pandang pekerja (usulan D321), jarak dari posisi terbaru
 * (usulan D316). Kartu hilang begitu daftar server tidak lagi memuatnya (D307).
 */
export function WorkerOfferCard({ order, me, membership }: { order: OrderDetail; me: Me; membership: MyMembership | undefined }) {
  const now = useOrderNow(order)
  const live = useLivePosition()
  const handlers = useWorkerOfferActions(order)
  const actions = getOrderActions(order, getWorkerViewer(order, me), now).filter((a) => a.id in handlers)
  const { running, press, confirmDialog } = useActionRunner(async (action) => handlers[action.id as WorkerActionId]())

  return (
    <OfferCardView
      order={order}
      now={now}
      actions={actions}
      running={running}
      onPress={press}
      href={`/pekerja/tugas/${order.id}`}
      distanceMeters={offerDistance(live, membership, order)}
    >
      {confirmDialog}
    </OfferCardView>
  )
}
