import type { Metadata } from "next"
import { Suspense } from "react"
import { OrdersPage } from "@/features/orders/components/orders-page"

export const metadata: Metadata = { title: "Pesanan saya" }

export default function PesananPage() {
  return (
    <Suspense fallback={null}>
      <OrdersPage />
    </Suspense>
  )
}
