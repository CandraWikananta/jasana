import type { Metadata } from "next"
import { Suspense } from "react"
import { OrderDetailSkeleton } from "@/features/orders/components/order-detail"
import { OwnerOrderDetail } from "@/features/orders/components/owner-order-detail"

export const metadata: Metadata = { title: "Detail pesanan" }

export default async function UsahaPesananDetailPage({ params }: PageProps<"/usaha/pesanan/[id]">) {
  const { id } = await params
  // Suspense: tab Pesan dan Riwayat disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={<OrderDetailSkeleton />}>
      <OwnerOrderDetail id={id} />
    </Suspense>
  )
}
