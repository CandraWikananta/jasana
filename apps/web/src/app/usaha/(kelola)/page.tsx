import type { Metadata } from "next"
import { ProviderDashboard } from "@/features/orders/components/provider-dashboard"

export const metadata: Metadata = { title: "Usaha saya" }

export default function UsahaPage() {
  return <ProviderDashboard />
}
