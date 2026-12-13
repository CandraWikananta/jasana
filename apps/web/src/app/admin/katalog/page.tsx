import type { Metadata } from "next"
import { Suspense } from "react"
import { CatalogAdmin } from "@/features/admin/components/catalog-admin"

export const metadata: Metadata = { title: "Katalog" }

export default function AdminKatalogPage() {
  // Suspense: sub-kategori yang dibuka lewat `?sub=` dibaca dengan useSearchParams (usulan D418).
  return (
    <Suspense fallback={null}>
      <CatalogAdmin />
    </Suspense>
  )
}
