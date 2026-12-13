import { apiFetch, serverInit, type ServerOrigin } from "@/lib/api-client"
import type { Attribute, Category, Subcategory } from "@/types/api/catalog"

/** `origin`: visitorHeaders() (butir 0 W9b) atau "shared" untuk cache beranda (usulan D413); client tidak mengisinya. */
export function listCategories(origin?: ServerOrigin) {
  return apiFetch<Category[]>("/categories", serverInit(origin))
}

export function listAttributes(subcategoryId: string, forwarded?: HeadersInit) {
  return apiFetch<Attribute[]>(`/subcategories/${encodeURIComponent(subcategoryId)}/attributes`, { headers: forwarded })
}

/** Sub-kategori aktif satu kategori (editor jasa, PRD Frontend 5.9). 404 kalau kategorinya nonaktif. */
export function listSubcategories(categoryId: string) {
  return apiFetch<Subcategory[]>(`/categories/${encodeURIComponent(categoryId)}/subcategories`)
}
