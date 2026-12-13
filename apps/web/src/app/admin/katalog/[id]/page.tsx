import { redirect } from "next/navigation"

/**
 * Usulan D418 (R3): pengelolaan isian pindah ke tabel bertingkat /admin/katalog. Rute lama tetap ada sebagai
 * pengalih, karena tautan usulan yang disetujui dan markah admin masih menunjuk ke sini. Penjagaan area admin
 * tetap di layout tujuan (AreaGate) dan di Express.
 */
export default async function AdminSubkategoriPage({ params }: PageProps<"/admin/katalog/[id]">) {
  const { id } = await params
  redirect(`/admin/katalog?sub=${encodeURIComponent(id)}`)
}
