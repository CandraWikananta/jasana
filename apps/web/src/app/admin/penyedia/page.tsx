import type { Metadata } from "next"
import { Suspense } from "react"
import { ApplicationsAdmin } from "@/features/admin/components/providers-admin"

export const metadata: Metadata = { title: "Pendaftaran penyedia" }

export default function AdminPenyediaPage() {
  // Suspense: filter status dan halaman disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={null}>
      <ApplicationsAdmin />
    </Suspense>
  )
}
