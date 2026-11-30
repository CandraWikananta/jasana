import type { Metadata } from "next"
import { Suspense } from "react"
import { TypeUpgradesAdmin } from "@/features/admin/components/providers-admin"

export const metadata: Metadata = { title: "Perubahan tipe" }

export default function AdminPerubahanTipePage() {
  // Suspense: halaman tabel disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={null}>
      <TypeUpgradesAdmin />
    </Suspense>
  )
}
