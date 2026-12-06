import { cache } from "react"
import { apiFetch, ApiError } from "@/lib/api-client"
import type { KycDocumentType } from "@/types/api/admin"
import type {
  ApplyProviderInput,
  KycUploadResult,
  ProviderDetail,
  ProviderProfile,
  ProviderProfileInput,
  ProviderWorker,
  PublicProvider,
} from "@/types/api/provider"

// React.cache: generateMetadata dan halaman profil memakai satu fetch per request. `forwarded` dari
// visitorHeaders() juga di-cache per request, jadi kuncinya tetap sama di kedua pemanggil.
export const getProvider = cache((id: string, forwarded?: HeadersInit) =>
  apiFetch<PublicProvider>(`/providers/${encodeURIComponent(id)}`, { headers: forwarded }),
)

/** GET /providers/me/workers (pemilik). Tidak ada endpoint kandidat per order (PRD 12.1 no. 7), jadi disaring di client. */
export async function listMyWorkers(): Promise<ProviderWorker[]> {
  return (await apiFetch<ProviderWorker[]>("/providers/me/workers", { query: { membership_status: "ACTIVE" } })).data
}

/** GET /providers/me. null kalau akun ini belum pernah mendaftar (404), bukan galat. */
export async function getMyProvider(): Promise<ProviderDetail | null> {
  try {
    return (await apiFetch<ProviderDetail>("/providers/me")).data
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

/** POST /providers/apply: membuat DRAFT, mengubah DRAFT, atau membuka putaran baru setelah REJECTED. */
export async function applyProvider(input: ApplyProviderInput): Promise<ProviderDetail> {
  return (await apiFetch<ProviderDetail>("/providers/apply", { method: "POST", body: JSON.stringify(input) })).data
}

/** POST /providers/me/kyc-documents, multipart lewat API (D80). Satu berkas per request. */
export async function uploadKycDocument(documentType: KycDocumentType, file: File): Promise<KycUploadResult> {
  const body = new FormData()
  body.append("document_type", documentType)
  body.append("file", file)
  return (await apiFetch<KycUploadResult>("/providers/me/kyc-documents", { method: "POST", body })).data
}

/** PATCH /providers/me (VERIFIED saja). Hanya field yang berubah. */
export async function updateMyProvider(input: ProviderProfileInput): Promise<ProviderProfile> {
  return (await apiFetch<ProviderProfile>("/providers/me", { method: "PATCH", body: JSON.stringify(input) })).data
}

/** POST /providers/me/type-upgrade, naik ke BUSINESS (D47). Dokumennya diunggah sesudahnya. */
export async function requestBusinessUpgrade(businessName: string): Promise<ProviderProfile> {
  return (
    await apiFetch<ProviderProfile>("/providers/me/type-upgrade", {
      method: "POST",
      body: JSON.stringify({ provider_type: "BUSINESS", business_name: businessName }),
    })
  ).data
}
