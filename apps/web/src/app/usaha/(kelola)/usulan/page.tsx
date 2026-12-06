import type { Metadata } from "next"
import { Suspense } from "react"
import { ProposalsPage } from "@/features/taxonomy/components/proposals-page"

export const metadata: Metadata = { title: "Usulan" }

export default function UsahaUsulanPage() {
  // Suspense: halaman daftar dan prefill formulir disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={null}>
      <ProposalsPage />
    </Suspense>
  )
}
