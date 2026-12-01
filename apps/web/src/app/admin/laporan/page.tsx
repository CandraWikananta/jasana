import type { Metadata } from "next"
import { Suspense } from "react"
import { ReportsAdmin } from "@/features/admin/components/reports-admin"

export const metadata: Metadata = { title: "Laporan" }

export default function AdminLaporanPage() {
  // Suspense: tab, periode, dan halaman disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={null}>
      <ReportsAdmin />
    </Suspense>
  )
}
