import type { Metadata } from "next"
import { Suspense } from "react"
import { WithdrawalsAdmin } from "@/features/admin/components/withdrawals-admin"

export const metadata: Metadata = { title: "Pencairan" }

export default function AdminPencairanPage() {
  // Suspense: filter status dan halaman disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={null}>
      <WithdrawalsAdmin />
    </Suspense>
  )
}
