import "server-only"
import { cacheLife } from "next/cache"
import { listCategories } from "@/features/catalog/api"
import { searchListings } from "@/features/listings/api"
import { CARDS_PER_SECTION, pickSections, type CategorySection } from "./sections"

/**
 * Usulan D413: data beranda sama untuk semua pengunjung, jadi disimpan satu kali di server Next dan
 * diperbarui di belakang layar tiap 5 menit (sama dengan TTL cache sub-kategori di API). Ke API hanya
 * 1 + N kategori permintaan per 5 menit, tidak bertambah per kunjungan, sehingga batas global 100/menit
 * per IP tidak habis saat responden UAT berbagi satu IP kampus.
 *
 * Sengaja tanpa visitorHeaders(): hasilnya dipakai semua orang, jadi IP pengunjung pertama tidak boleh ikut
 * tersimpan (pengecualian sadar D386). Fetch-nya terhitung atas IP server Next, kecil dan tetap.
 *
 * Galat dilempar, bukan diganti daftar kosong: hasil yang gagal tidak di-cache, dan pemanggil menampilkan
 * ErrorState. Pemanggil wajib `await connection()` lebih dulu supaya `next build` tidak butuh API hidup.
 */
export async function getBerandaCatalog(): Promise<CategorySection[]> {
  "use cache"
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 })

  const { data: categories } = await listCategories("shared")
  const results = await Promise.all(
    categories.map((c) => searchListings({ category_id: c.id, sort: "popular", limit: CARDS_PER_SECTION }, "shared")),
  )
  return pickSections(
    categories,
    results.map((r) => r.data),
  )
}
