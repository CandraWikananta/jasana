"use client"

import type { OrderActorType } from "@jasana/shared"
import { ErrorState } from "@/components/shared/error-state"
import { Skeleton } from "@/components/ui/skeleton"
import { ApiError } from "@/lib/api-client"
import { ORDER_ACTOR_LABEL } from "@/lib/enum-labels"
import { getErrorMessage } from "@/lib/error-messages"
import { ORDER_STATUS_META } from "@/lib/order-status"
import { formatTanggalJam } from "@/lib/time"
import { cn } from "@/lib/utils"
import { useOrderHistory } from "../queries"

/**
 * OrderTimeline DS 6.2 dari GET /orders/:id/history. Terbaru di atas, pola pelacakan pesanan yang
 * akrab di aplikasi belanja. `self` adalah aktor penampil, yang disebut "kamu".
 */
export function OrderTimeline({ orderId, self }: { orderId: string; self: OrderActorType | null }) {
  const { data, error, isPending, refetch } = useOrderHistory(orderId)

  if (isPending) {
    return (
      <ol className="flex flex-col gap-5 py-2" aria-busy="true" aria-label="Memuat riwayat">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex gap-3">
            <Skeleton className="mt-1 size-3 shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-1">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-60" />
            </div>
          </li>
        ))}
      </ol>
    )
  }
  if (!data) {
    return <ErrorState message={getErrorMessage(error instanceof ApiError ? error.code : null)} onRetry={() => void refetch()} />
  }

  const entries = [...data].reverse()
  return (
    <ol className="flex flex-col py-2">
      {entries.map((entry, index) => {
        const latest = index === 0
        const actor = entry.actor === self ? "kamu" : ORDER_ACTOR_LABEL[entry.actor]
        const title = entry.from_status === null ? "Pesanan dibuat" : ORDER_STATUS_META[entry.to_status].label
        return (
          <li key={entry.id} className="relative flex gap-3 pb-5 last:pb-0">
            {index < entries.length - 1 && <span aria-hidden className="absolute top-4 bottom-0 left-1.5 w-px -translate-x-1/2 bg-border" />}
            <span
              aria-hidden
              className={cn("relative mt-1.5 size-3 shrink-0 rounded-full border-2", latest ? "border-primary bg-primary" : "border-input bg-card")}
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className={cn("text-sm", latest ? "font-semibold" : "font-medium")}>{title}</p>
              <p className="text-xs text-muted-foreground">
                Oleh {actor} · <time dateTime={entry.created_at}>{formatTanggalJam(entry.created_at)}</time>
              </p>
              {/* Alasan DISPUTED dari server berupa kode ("Sengketa dibuka: POOR_QUALITY"), bukan teks pengguna;
                  detail komplain tampil di W3d. */}
              {entry.reason && entry.to_status !== "DISPUTED" && (
                <p className="text-sm break-words text-muted-foreground">{entry.reason}</p>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
