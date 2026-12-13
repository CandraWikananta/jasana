import type { Category } from "@/types/api/catalog"
import type { ListingCard } from "@/types/api/listing"

/** Usulan D412: paling banyak enam bagian kategori, masing-masing empat jasa terpopuler. */
export const MAX_SECTIONS = 6
export const CARDS_PER_SECTION = 4

export interface CategorySection {
  id: string
  name: string
  icon_name: string | null
  listings: ListingCard[]
}

/**
 * Kategori tanpa jasa tayang tidak ditampilkan. Urutan mengikuti GET /categories (display_order lalu nama,
 * dari API), lalu dipotong enam. Pemotongan setelah penyaringan, supaya kategori kosong di depan tidak
 * menghabiskan jatah.
 */
export function pickSections(categories: readonly Category[], listingsByCategory: readonly ListingCard[][]): CategorySection[] {
  return categories
    .map((c, i) => ({
      id: c.id,
      name: c.name,
      icon_name: c.icon_name,
      listings: (listingsByCategory[i] ?? []).slice(0, CARDS_PER_SECTION),
    }))
    .filter((s) => s.listings.length > 0)
    .slice(0, MAX_SECTIONS)
}

/** "Lihat semua" membuka pencarian berfilter kategori dengan urutan yang sama (terpopuler). */
export function sectionHref(categoryId: string): string {
  return `/cari?${new URLSearchParams({ category_id: categoryId, sort: "popular" })}`
}
