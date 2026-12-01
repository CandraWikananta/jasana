import type { Metadata } from "next"
import { Suspense } from "react"
import { TaxonomyAdmin } from "@/features/admin/components/taxonomy-admin"

export const metadata: Metadata = { title: "Usulan" }

export default function AdminUsulanPage() {
  // Suspense: filter status, jenis, dan halaman disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={null}>
      <TaxonomyAdmin />
    </Suspense>
  )
}
