"use client"

import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query"
import { listSubcategories } from "@/features/catalog/api"
import { useCategories } from "@/features/catalog/queries"
import { qk } from "@/lib/query-keys"
import type { SubmitTaxonomyRequestBody } from "@/types/api/admin"
import { listMyTaxonomyRequests, submitTaxonomyRequest } from "./api"

/** Usulanku. Selalu diambil ulang saat dibuka: keputusan admin bisa datang kapan saja. */
export function useMyTaxonomyRequests(page: number) {
  return useQuery({
    queryKey: qk.taxonomyMine.page(page),
    queryFn: () => listMyTaxonomyRequests(page),
    staleTime: 0,
    placeholderData: keepPreviousData,
  })
}

/** Kirim usulan. Daftar Usulanku diambil ulang setelahnya, berhasil atau gagal (D284). */
export function useSubmitTaxonomyRequest() {
  const client = useQueryClient()
  return useMutation({
    mutationKey: [...qk.taxonomyMine.all, "submit"],
    mutationFn: (body: SubmitTaxonomyRequestBody) => submitTaxonomyRequest(body),
    onSettled: () => client.invalidateQueries({ queryKey: qk.taxonomyMine.all }),
  })
}

/**
 * Kategori pemilik sebuah sub-kategori. Detail jasa hanya membawa sub-kategori, jadi tautan "Usulkan pilihan"
 * dari editor tidak tahu kategorinya. Sub-kategori seluruh kategori aktif dibaca (cache 5 menit yang sama dengan
 * editor) hanya kalau dibutuhkan. `undefined` selama memuat, `null` kalau tidak ditemukan atau sudah nonaktif.
 */
export function useCategoryOfSubcategory(subcategoryId: string | undefined): string | null | undefined {
  const categories = useCategories(subcategoryId !== undefined)
  const subs = useQueries({
    queries: (subcategoryId ? (categories.data?.data ?? []) : []).map((c) => ({
      queryKey: qk.subcategories(c.id),
      queryFn: async () => (await listSubcategories(c.id)).data,
      staleTime: 5 * 60_000,
    })),
  })
  if (!subcategoryId) return null
  if (!categories.data) return categories.isError ? null : undefined
  for (const result of subs) {
    const found = result.data?.find((s) => s.id === subcategoryId)
    if (found) return found.category_id
  }
  return subs.some((r) => r.isPending) ? undefined : null
}
