import { apiFetch } from "@/lib/api-client"
import type { Attribute, Category, Subcategory } from "@/types/api/catalog"

/** `forwarded`: visitorHeaders() saat dipanggil Server Component (butir 0 W9b); client tidak mengisinya. */
export function listCategories(forwarded?: HeadersInit) {
  return apiFetch<Category[]>("/categories", { headers: forwarded })
}

export function listAttributes(subcategoryId: string, forwarded?: HeadersInit) {
  return apiFetch<Attribute[]>(`/subcategories/${encodeURIComponent(subcategoryId)}/attributes`, { headers: forwarded })
}

/** Sub-kategori aktif satu kategori (editor jasa, PRD Frontend 5.9). 404 kalau kategorinya nonaktif. */
export function listSubcategories(categoryId: string) {
  return apiFetch<Subcategory[]>(`/categories/${encodeURIComponent(categoryId)}/subcategories`)
}
