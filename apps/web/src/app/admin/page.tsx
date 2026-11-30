import type { Metadata } from "next"
import { AdminOverview } from "@/features/admin/components/admin-overview"

export const metadata: Metadata = { title: "Ringkasan" }

export default function AdminPage() {
  return <AdminOverview />
}
