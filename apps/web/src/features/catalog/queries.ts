import { useQuery } from "@tanstack/react-query"
import { qk } from "@/lib/query-keys"
import { listCategories, listSubcategories } from "./api"

export function useCategories(enabled = true) {
  return useQuery({ queryKey: qk.categories, queryFn: () => listCategories(), staleTime: 5 * 60_000, enabled })
}

export function useSubcategories(categoryId: string | undefined) {
  return useQuery({
    queryKey: qk.subcategories(categoryId ?? ""),
    queryFn: async () => (await listSubcategories(categoryId!)).data,
    enabled: Boolean(categoryId),
    staleTime: 5 * 60_000,
  })
}
