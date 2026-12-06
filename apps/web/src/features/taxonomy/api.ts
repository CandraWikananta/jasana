import { apiFetch } from "@/lib/api-client"
import type { SubmitTaxonomyRequestBody, TaxonomyRequest } from "@/types/api/admin"

// Usulan taksonomi dari sisi penyedia (D74, PRD Frontend 4.2 /usaha/usulan). Keduanya butuh profil penyedia.

export const TAXONOMY_MINE_PAGE_SIZE = 10

/** GET /taxonomy-requests/mine: terbaru dulu. */
export function listMyTaxonomyRequests(page: number) {
  return apiFetch<TaxonomyRequest[]>("/taxonomy-requests/mine", { query: { page, limit: TAXONOMY_MINE_PAGE_SIZE } })
}

/** POST /taxonomy-requests. 429 TAXONOMY_REQUEST_LIMIT kalau sudah ada tiga yang menunggu. */
export async function submitTaxonomyRequest(body: SubmitTaxonomyRequestBody): Promise<TaxonomyRequest> {
  return (await apiFetch<TaxonomyRequest>("/taxonomy-requests", { method: "POST", body: JSON.stringify(body) })).data
}
