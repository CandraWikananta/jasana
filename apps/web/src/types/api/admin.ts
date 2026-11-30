import type { ProviderVerificationStatus } from "./auth"
import type { ProviderType } from "./provider"
import type { Withdrawal } from "./wallet"

// Bentuk JSON apps/api/src/modules/admin/admin-providers.service.ts dan wallets/withdrawals.service.ts (admin).

export type KycDocumentType = "KTP" | "SELFIE_KTP" | "NPWP" | "CERTIFICATE" | "BUSINESS_LICENSE"
export type KycDocumentStatus = "PENDING" | "APPROVED" | "REJECTED"

/** providers.mapper.ts toProviderDto, hanya field yang dipakai halaman admin. */
interface AdminProvider {
  id: string
  user_id: string
  provider_type: ProviderType
  requested_provider_type: ProviderType | null
  business_name: string | null
  verification_status: ProviderVerificationStatus
  rejection_reason: string | null
  base_address: string | null
  service_radius_km: number | null
  created_at: string
  updated_at: string
}

export interface Applicant {
  id: string
  full_name: string
  email: string
  phone: string
}

export interface KycDocument {
  id: string
  document_type: KycDocumentType
  status: KycDocumentStatus
  note: string | null
  uploaded_at: string
  reviewed_at: string | null
}

/** GET /admin/provider-applications. `document_count` hanya dokumen PENDING. */
export interface ApplicationSummary extends AdminProvider {
  applicant: Applicant
  document_count: number
}

/** GET /admin/provider-applications/:id. `signed_url` null kalau Storage gagal menandatangani (D80). */
export interface ApplicationDetail extends AdminProvider {
  applicant: Applicant
  documents: (KycDocument & { signed_url: string | null; signed_url_expires_in: number })[]
  missing_documents: KycDocumentType[]
}

/** GET /admin/type-upgrade-requests: dokumen usaha PENDING tanpa signed URL. */
export interface TypeUpgradeRequest extends AdminProvider {
  applicant: Applicant
  business_documents: KycDocument[]
}

/** GET /admin/withdrawals: nomor rekening utuh, disamarkan di tabel (usulan D341). */
export interface AdminWithdrawal extends Withdrawal {
  xendit_payout_id: string | null
  xendit_payout_status: string | null
  provider: { id: string; business_name: string | null }
}

/** POST /admin/withdrawals/:id/sync (H106). */
export interface WithdrawalSyncResult {
  withdrawal: Withdrawal
  sync: { gateway_status: string | null; outcome: "PROCESSED" | "IGNORED" | "NOT_FOUND"; message: string | null }
}

export type DisputeDecision = "RELEASE" | "PARTIAL" | "REFUND"

/** Body POST /admin/disputes/:id/resolve. `refund_amount` adalah putusan admin, bukan hasil hitungan (aturan web 2). */
export type ResolveDisputeBody =
  | { decision: "RELEASE" | "REFUND"; resolution_note: string }
  | { decision: "PARTIAL"; resolution_note: string; refund_amount: number }
