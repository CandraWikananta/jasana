import type { Metadata } from "next"
import { Suspense } from "react"
import { WorkersPage } from "@/features/workforce/components/workers-page"

export const metadata: Metadata = { title: "Pekerja" }

export default function UsahaPekerjaPage() {
  // Suspense: tab Pelamar atau Aktif disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={null}>
      <WorkersPage />
    </Suspense>
  )
}
