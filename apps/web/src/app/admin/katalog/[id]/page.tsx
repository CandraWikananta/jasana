import type { Metadata } from "next"
import { SubcategoryAdmin } from "@/features/admin/components/subcategory-admin"

export const metadata: Metadata = { title: "Kelola sub-kategori" }

export default async function AdminSubkategoriPage({ params }: PageProps<"/admin/katalog/[id]">) {
  const { id } = await params
  return <SubcategoryAdmin id={id} />
}
