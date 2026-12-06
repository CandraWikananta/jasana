import type { Metadata } from "next"
import { Suspense } from "react"
import { RefundsAdmin } from "@/features/admin/components/refunds-admin"

export const metadata: Metadata = { title: "Pengembalian dana" }

export default function AdminPengembalianDanaPage() {
  // Suspense: filter status dan halaman disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={null}>
      <RefundsAdmin />
    </Suspense>
  )
}
