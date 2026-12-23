import Link from "next/link"
import { ModeBadge } from "@/components/shared/mode-badge"
import { MoneyText } from "@/components/shared/money-text"
import { StatusBadge } from "@/components/shared/status-badge"
import { Skeleton } from "@/components/ui/skeleton"
import { formatTanggalJam } from "@/lib/time"
import type { OrderDetail } from "@/types/api/order"

const FRAME = "rounded-lg border border-border bg-card text-card-foreground"

/**
 * Kartu daftar pesanan: seluruh kartu satu tautan, pola ListingCard (DS 6.2). Area usaha mengganti
 * tujuannya dan menyembunyikan nama usaha (usahanya sendiri); `extra` untuk hitung mundur di dashboard.
 */
export function OrderCard({
  order,
  href = `/pesanan/${order.id}`,
  showProvider = true,
  extra,
}: {
  order: OrderDetail
  href?: string
  showProvider?: boolean
  extra?: React.ReactNode
}) {
  const when = order.scheduled_at ? formatTanggalJam(order.scheduled_at) : `Dipesan ${formatTanggalJam(order.created_at)}`
  return (
    <Link
      href={href}
      className={`group card-lift flex flex-col gap-3 p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${FRAME}`}
    >
      <div className="flex flex-wrap gap-2">
        <StatusBadge status={order.status} />
        <ModeBadge mode={order.booking_mode} />
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="line-clamp-2 font-semibold break-words group-hover:underline">{order.listing.title}</h2>
        {showProvider && order.provider.business_name && <p className="truncate text-sm text-muted-foreground">{order.provider.business_name}</p>}
        <p className="text-sm text-muted-foreground">{when}</p>
        {extra}
      </div>
      {/* mt-auto: di grid kartu setinggi baris (daftar tugas pekerja, usulan D442), nomor pesanan tetap di dasar kartu. */}
      <div className="mt-auto flex items-baseline justify-between gap-4 border-t border-border pt-3">
        <span translate="no" className="min-w-0 truncate text-xs font-medium text-muted-foreground tabular-nums">
          {order.order_number}
        </span>
        {order.price && <MoneyText amount={order.price.total_amount} className="shrink-0 font-semibold" />}
      </div>
    </Link>
  )
}

export function OrderCardSkeleton() {
  return (
    <div className={`flex flex-col gap-3 p-4 ${FRAME}`}>
      <div className="flex gap-2">
        <Skeleton className="h-7 w-36 rounded-full" />
        <Skeleton className="h-7 w-24 rounded-full" />
      </div>
      <div className="flex flex-col gap-0.5">
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-5 w-52" />
      </div>
      <div className="flex justify-between gap-4 border-t border-border pt-3">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="h-6 w-24" />
      </div>
    </div>
  )
}
