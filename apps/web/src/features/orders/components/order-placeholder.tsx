"use client"

import { ClipboardCheck } from "lucide-react"
import Link from "next/link"
import { ErrorState } from "@/components/shared/error-state"
import { NotFoundView } from "@/components/shared/not-found-view"
import { StatusBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ApiError, isNotFound } from "@/lib/api-client"
import { getErrorMessage, UNKNOWN_ERROR_MESSAGE } from "@/lib/error-messages"
import { useOrder } from "../queries"

// shortcut: tampilan sementara sampai detail pesanan W3b (Matriks-UI-Order) dibangun di rute yang sama.
export function OrderPlaceholder({ id }: { id: string }) {
  const { data: order, error, refetch } = useOrder(id)

  if (error) {
    if (isNotFound(error)) return <NotFoundView title="Pesanan tidak ditemukan" href="/pesanan" actionLabel="Ke pesanan saya" />
    return <ErrorState message={error instanceof ApiError ? getErrorMessage(error.code) : UNKNOWN_ERROR_MESSAGE} onRetry={() => void refetch()} />
  }
  if (!order) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center gap-3 py-16" aria-busy="true" aria-label="Memuat pesanan">
        <Skeleton className="size-12 rounded-full" />
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-5 w-64" />
      </div>
    )
  }
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-4 py-16 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <ClipboardCheck aria-hidden className="size-6" />
      </div>
      <div className="flex flex-col items-center gap-2">
        <h1 className="text-h2 font-semibold text-balance">{order.listing.title}</h1>
        <p className="text-sm text-muted-foreground">
          Nomor pesanan{" "}
          <span translate="no" className="font-semibold text-foreground tabular-nums">
            {order.order_number}
          </span>
        </p>
        <StatusBadge status={order.status} />
      </div>
      <Button asChild variant="outline">
        <Link href="/pesanan">Ke pesanan saya</Link>
      </Button>
    </div>
  )
}
