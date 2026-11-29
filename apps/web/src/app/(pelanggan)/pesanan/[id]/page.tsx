import type { Metadata } from "next"
import { Suspense } from "react"
import { ClientOrderDetail } from "@/features/orders/components/client-order-detail"
import { OrderDetailSkeleton } from "@/features/orders/components/order-detail"

export const metadata: Metadata = { title: "Detail pesanan" }

export default async function PesananDetailPage({ params }: PageProps<"/pesanan/[id]">) {
  const { id } = await params
  // Suspense: tab Pesan dan Riwayat disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={<OrderDetailSkeleton />}>
      <ClientOrderDetail id={id} />
    </Suspense>
  )
}
