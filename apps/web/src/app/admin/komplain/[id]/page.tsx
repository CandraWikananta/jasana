import type { Metadata } from "next"
import { Suspense } from "react"
import { DisputeReview } from "@/features/admin/components/disputes-admin"

export const metadata: Metadata = { title: "Periksa komplain" }

export default async function AdminKomplainDetailPage({ params }: PageProps<"/admin/komplain/[id]">) {
  const { id } = await params
  return (
    <Suspense fallback={null}>
      <DisputeReview id={id} />
    </Suspense>
  )
}
