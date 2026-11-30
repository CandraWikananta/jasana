import type { Metadata } from "next"
import { Suspense } from "react"
import { DisputesAdmin } from "@/features/admin/components/disputes-admin"

export const metadata: Metadata = { title: "Komplain" }

export default function AdminKomplainPage() {
  // Suspense: filter status dan halaman disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={null}>
      <DisputesAdmin />
    </Suspense>
  )
}
