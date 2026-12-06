import type { Metadata } from "next"
import { Suspense } from "react"
import { NotificationsView } from "@/features/notifications/components/notifications-view"

export const metadata: Metadata = { title: "Notifikasi" }

// Satu feed per akun di layout area ini (usulan D372). Suspense: filter dan halaman di query URL.
export default function PekerjaNotifikasiPage() {
  return (
    <Suspense fallback={null}>
      <NotificationsView />
    </Suspense>
  )
}
