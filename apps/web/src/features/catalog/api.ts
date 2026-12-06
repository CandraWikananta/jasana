import { apiFetch } from "@/lib/api-client"
import type { Attribute, Category, Subcategory } from "@/types/api/catalog"

export function listCategories() {
  return apiFetch<Category[]>("/categories")
}

export function listAttributes(subcategoryId: string) {
  return apiFetch<Attribute[]>(`/subcategories/${encodeURIComponent(subcategoryId)}/attributes`)
}

/** Sub-kategori aktif satu kategori (editor jasa, PRD Frontend 5.9). 404 kalau kategorinya nonaktif. */
export function listSubcategories(categoryId: string) {
  return apiFetch<Subcategory[]>(`/categories/${encodeURIComponent(categoryId)}/subcategories`)
}
