import { cache } from "react"
import { apiFetch } from "@/lib/api-client"
import type { ProviderWorker, PublicProvider } from "@/types/api/provider"

// React.cache: generateMetadata dan halaman profil memakai satu fetch per request.
export const getProvider = cache((id: string) => apiFetch<PublicProvider>(`/providers/${encodeURIComponent(id)}`))

/** GET /providers/me/workers (pemilik). Tidak ada endpoint kandidat per order (PRD 12.1 no. 7), jadi disaring di client. */
export async function listMyWorkers(): Promise<ProviderWorker[]> {
  return (await apiFetch<ProviderWorker[]>("/providers/me/workers", { query: { membership_status: "ACTIVE" } })).data
}
