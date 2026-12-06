import type { Metadata } from "next"
import { Suspense } from "react"
import { MyListingsPage } from "@/features/listings/components/my-listings-page"

export const metadata: Metadata = { title: "Jasa saya" }

export default function UsahaJasaPage() {
  // Suspense: tab status dan halaman tabel disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={null}>
      <MyListingsPage />
    </Suspense>
  )
}
