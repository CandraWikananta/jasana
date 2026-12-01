import type { Metadata } from "next"
import { CatalogAdmin } from "@/features/admin/components/catalog-admin"

export const metadata: Metadata = { title: "Katalog" }

export default function AdminKatalogPage() {
  return <CatalogAdmin />
}
