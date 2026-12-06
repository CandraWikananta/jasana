import type { AttributeDataType, AttributeRole } from "./catalog"
import type { MembershipStatus, RefundStatus, TaxonomyRequestStatus, TaxonomyRequestType } from "./enums"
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

/** GET /admin/refunds (toDto di refunds.service.ts). Uang integer rupiah. */
export interface AdminRefund {
  id: string
  order_id: string
  order_number: string
  payment_id: string
  /** Metode dari invoice: FAKE, EWALLET, BANK_TRANSFER, dan seterusnya. Null kalau belum tercatat. */
  payment_method: string | null
  type: "FULL" | "PARTIAL"
  amount: number
  includes_platform_fee: boolean
  reason: string
  status: RefundStatus
  xendit_refund_id: string | null
  initiated_by: string | null
  /** Terisi kalau diselesaikan admin; null pada COMPLETED berarti diselesaikan gateway. */
  completed_by: string | null
  completion_note: string | null
  created_at: string
  completed_at: string | null
}

/** POST /admin/refunds/:id/sync (H106, usulan D140 no. 5). */
export interface RefundSyncResult {
  refund: AdminRefund
  sync: { gateway_status: string | null; outcome: "PROCESSED" | "IGNORED" | "RETRIED" | "NOT_FOUND"; message: string | null }
}

export type DisputeDecision = "RELEASE" | "PARTIAL" | "REFUND"

/** Body POST /admin/disputes/:id/resolve. `refund_amount` adalah putusan admin, bukan hasil hitungan (aturan web 2). */
export type ResolveDisputeBody =
  | { decision: "RELEASE" | "REFUND"; resolution_note: string }
  | { decision: "PARTIAL"; resolution_note: string; refund_amount: number }

/** Usulan taksonomi (taxonomy.service.ts toDto). Larik datar, diurutkan per sub-kategori dan atribut. */
export interface TaxonomyRequest {
  id: string
  request_type: TaxonomyRequestType
  status: TaxonomyRequestStatus
  provider: { id: string; name: string }
  category: { id: string; name: string } | null
  subcategory: { id: string; name: string } | null
  attribute_key: string | null
  /** Label isian untuk usulan pilihan, juga setelah isiannya nonaktif (usulan D384). Null untuk jenis lain. */
  attribute_label: string | null
  proposed_name: string
  work_description: string | null
  price_factors: string | null
  common_questions: string | null
  duration_min_minutes: number | null
  duration_max_minutes: number | null
  booking_mode_suggestion: "SCHEDULED" | "AVAILABLE_NOW" | "BOTH" | null
  market_price_min: number | null
  market_price_max: number | null
  proposed_role: AttributeRole | null
  proposed_data_type: AttributeDataType | null
  affects_price: boolean | null
  proposed_options: string | null
  reason: string | null
  admin_note: string | null
  resulting_id: string | null
  reviewed_at: string | null
  created_at: string
}

/** Body POST /taxonomy-requests (taxonomy.schema.ts submitRequestSchema), bercabang per jenis (H56). */
export type SubmitTaxonomyRequestBody =
  | {
      request_type: "NEW_SUBCATEGORY"
      category_id: string
      proposed_name: string
      work_description: string
      price_factors?: string
      common_questions?: string
      duration_min_minutes?: number
      duration_max_minutes?: number
      booking_mode_suggestion?: "SCHEDULED" | "AVAILABLE_NOW" | "BOTH"
      market_price_min?: number
      market_price_max?: number
      reason?: string
    }
  | {
      request_type: "NEW_ATTRIBUTE"
      subcategory_id: string
      proposed_name: string
      reason: string
      proposed_role?: AttributeRole
      proposed_data_type?: AttributeDataType
      affects_price?: boolean
      proposed_options?: string
    }
  | { request_type: "NEW_ATTRIBUTE_OPTION"; subcategory_id: string; attribute_key: string; proposed_name: string; reason?: string }

/** Body PATCH /admin/taxonomy-requests/:id. MERGED belum dipakai UI (W7b). */
export type TaxonomyDecisionBody =
  | { decision: "APPROVED"; admin_note?: string; definition: Record<string, unknown> }
  | { decision: "REJECTED"; admin_note: string }

/** Baris GET /admin/reviews (reviews.service.ts AdminReviewDto). Komentar dan balasan teks biasa. */
export interface AdminReview {
  id: string
  order_id: string
  order_number: string
  listing_id: string
  listing_title: string
  provider_profile_id: string
  client_id: string
  client_name: string
  /** Nama tersamar seperti di halaman jasa; admin memakai `client_name`. */
  reviewer_name: string
  rating: number
  comment: string | null
  provider_reply: string | null
  provider_replied_at: string | null
  is_visible: boolean
  created_at: string
}

/** Kunci SETTING_REGISTRY backend (settings.service.ts), urutan sama dengan GET /admin/settings. */
export const SETTING_KEYS = [
  "platform_fee_percentage",
  "geolocation_radius_meters",
  "available_now_response_minutes",
  "scheduled_approval_hours",
  "settlement_holding_hours",
  "payment_window_minutes",
  "verification_max_attempts",
  "verification_lockout_minutes",
  "available_now_offer_limit",
  "worker_presence_timeout_minutes",
  "schedule_conflict_buffer_minutes",
  "email_retry_max_attempts",
  "guest_chat_message_limit",
  "guest_chat_ip_hourly_limit",
  "guest_chat_daily_global_limit",
  "guest_chat_session_hours",
  "listing_faq_max_items",
  "order_message_max_length",
  "order_message_rate_per_minute",
  "review_window_days",
  "kyc_document_max_size_mb",
  "dispute_evidence_max_size_mb",
  "orphan_upload_cleanup_hours",
  "withdrawal_min_amount",
  "withdrawal_admin_fee",
] as const
export type SettingKey = (typeof SETTING_KEYS)[number]

/** Satu butir GET /admin/settings (PRD Backend 4.4). `description` versi backend, tidak ditampilkan (setting-meta.ts). */
export interface SettingDto {
  key: SettingKey
  value: number
  default_value: number
  min: number
  max: number
  description: string
  source: "DATABASE" | "DEFAULT"
  updated_by: { id: string; full_name: string } | null
  updated_at: string | null
}

export type SettingsPatch = Partial<Record<SettingKey, number>>

/** Periode laporan admin, hari kalender WITA inklusif (D180, D200). */
export interface ReportPeriod {
  from: string
  to: string
  timezone: "WITA"
  days: number
}

export interface ReportData<Row, Totals> {
  period: ReportPeriod
  rows: Row[]
  totals: Totals
}

export const TRANSACTION_KEYS = [
  "order_masuk",
  "order_masuk_available_now",
  "order_masuk_scheduled",
  "order_dibayar",
  "nilai_dibayar",
  "order_selesai",
  "order_batal",
  "order_direfund",
] as const
export type TransactionFigures = Record<(typeof TRANSACTION_KEYS)[number], number>
export type TransactionRow = { tanggal: string } & TransactionFigures

export const REVENUE_KEYS = [
  "jumlah_order",
  "nilai_harga_dasar",
  "nilai_opsi_tambahan",
  "nilai_transaksi",
  "fee_dipungut",
  "fee_dikembalikan",
  "pendapatan_bersih",
  "dana_dilepas_ke_penyedia",
  "dikembalikan_ke_client",
] as const
export type RevenueFigures = Record<(typeof REVENUE_KEYS)[number], number>
export type RevenueRow = { tanggal: string } & RevenueFigures

export interface ProviderFigures {
  order_masuk: number
  order_diterima: number
  order_ditolak: number
  order_selesai: number
  sla_miss: number
  persen_sla_miss: number | null
  order_disengketakan: number
  nilai_transaksi_settled: number
  dana_dilepas: number
}
export interface ProviderReportRow extends ProviderFigures {
  provider_profile_id: string
  business_name: string | null
  provider_type: ProviderType
  rating_average_saat_ini: number
  rating_count_saat_ini: number
}

export interface WorkerFigures {
  order_selesai_sebagai_pj: number
  tawaran_masuk: number
  tawaran_ditolak: number
  sla_miss: number
  checkin_total: number
  checkin_valid: number
  persen_sla_miss: number | null
  persen_valid: number | null
  rata_jarak_meter: number | null
  rata_akurasi_gps: number | null
}
export interface WorkerReportRow extends WorkerFigures {
  worker_id: string
  display_name: string
  membership_status: MembershipStatus
  provider_profile_id: string
  business_name: string | null
}
