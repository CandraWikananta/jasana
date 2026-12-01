import type { Metadata } from "next"
import { Suspense } from "react"
import { ReviewsAdmin } from "@/features/admin/components/reviews-admin"

export const metadata: Metadata = { title: "Ulasan" }

export default function AdminUlasanPage() {
  // Suspense: filter dan halaman disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={null}>
      <ReviewsAdmin />
    </Suspense>
  )
}
