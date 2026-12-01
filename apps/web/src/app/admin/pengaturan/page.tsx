import type { Metadata } from "next"
import { SettingsAdmin } from "@/features/admin/components/settings-admin"

export const metadata: Metadata = { title: "Pengaturan" }

export default function AdminPengaturanPage() {
  return <SettingsAdmin />
}
