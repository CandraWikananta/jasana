import type { Metadata } from "next"
import { Suspense } from "react"
import { OrderDetailSkeleton } from "@/features/orders/components/order-detail"
import { WorkerOrderDetail } from "@/features/workers/components/worker-order-detail"

export const metadata: Metadata = { title: "Detail tugas" }

export default async function PekerjaTugasDetailPage({ params }: PageProps<"/pekerja/tugas/[id]">) {
  const { id } = await params
  // Suspense: tab Pesan dan Riwayat disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={<OrderDetailSkeleton narrow />}>
      <WorkerOrderDetail id={id} />
    </Suspense>
  )
}
