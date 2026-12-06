import { notFound } from "next/navigation"
import { findNavItem, navSlugs } from "@/components/layout/nav-items"
import { PlaceholderPage } from "@/components/shared/placeholder-page"

// Penampung sementara supaya menu sidebar tidak 404. Rute yang lebih spesifik menang begitu dibuat.
// Judul dan ikon diambil dari menu; slug di luar menu tetap 404.
// Menu yang sudah punya halaman sendiri tidak dibuat ulang di sini, supaya tidak ada dua keluaran untuk satu path.
const BUILT = new Set(["pesanan", "saldo", "profil", "jasa", "pekerja"])

export function generateStaticParams() {
  return navSlugs("usaha").filter(({ slug }) => !BUILT.has(slug[0]!))
}

export default async function UsahaPlaceholder({ params }: PageProps<"/usaha/[...slug]">) {
  const item = findNavItem("usaha", (await params).slug)
  if (!item) notFound()
  return <PlaceholderPage title={item.label} icon={item.icon} />
}
