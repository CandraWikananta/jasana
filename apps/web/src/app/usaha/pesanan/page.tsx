import type { Metadata } from "next"
import { Suspense } from "react"
import { ProviderOrdersPage } from "@/features/orders/components/orders-page"

export const metadata: Metadata = { title: "Pesanan usaha" }

export default function UsahaPesananPage() {
  // Suspense: tab disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={null}>
      <ProviderOrdersPage />
    </Suspense>
  )
}
