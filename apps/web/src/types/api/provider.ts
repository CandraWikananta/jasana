// Bentuk JSON GET /providers/:id (providers.service.ts getPublicProvider).
// Tanpa alamat dan koordinat basis usaha (D78).

import type { KycDocument } from "./admin"
import type { ProviderVerificationStatus } from "./auth"

export type ProviderType = "INDIVIDUAL" | "BUSINESS"

export interface PublicProvider {
  id: string
  /** business_name, atau nama pemilik untuk INDIVIDUAL tanpa nama usaha. */
  display_name: string
  business_name: string | null
  bio: string | null
  provider_type: ProviderType
  service_radius_km: number | null
  rating_average: number
  rating_count: number
  completed_orders_count: number
  verified_at: string | null
  accepts_worker_applications: boolean
  listings: { id: string; title: string }[]
}

/** Butir GET /providers/me/workers (workers.mapper.ts toWorkerDto), hanya field yang dipakai web. */
export interface ProviderWorker {
  id: string
  display_name: string
  is_owner: boolean
  membership_status: "PENDING" | "ACTIVE" | "REJECTED" | "RESIGNED"
  accepts_assignments: boolean
  is_available: boolean
  /** Jasa tempat pekerja ini dipetakan (D50). Untuk pelamar PENDING: jasa yang dicentangnya sendiri (D52). */
  listings: { id: string; title: string; status: string }[]
  /** Akun di balik keanggotaan. Kontak tidak ditampilkan di Kelola pekerja (PRD Frontend 5.10). */
  user: { id: string; full_name: string }
  /** Teks bebas dari lamaran. */
  experience_note: string | null
  /** Waktu melamar. */
  created_at: string
  approved_at: string | null
}

/** Body POST /providers/:id/worker-applications (workers.schema.ts workerApplicationSchema). */
export interface WorkerApplicationInput {
  listing_ids: string[]
  experience_note?: string
  display_name?: string
}

// ---------------------------------------------------------------------------
// Pendaftaran dan profil usaha milik penampil (providers.service.ts, kyc.service.ts)
// ---------------------------------------------------------------------------

/** Dokumen wajib yang belum ada pada putaran pengajuan ini (kyc-rules.ts missingDocuments). */
export type RequiredDocument = "KTP" | "SELFIE_KTP" | "NPWP_OR_BUSINESS_LICENSE"

/** providers.mapper.ts toProviderDto: balasan PATCH /providers/me dan type-upgrade. */
export interface ProviderProfile {
  id: string
  user_id: string
  provider_type: ProviderType
  /** Terisi selama pengajuan naik tipe menunggu admin (D47). */
  requested_provider_type: ProviderType | null
  business_name: string | null
  bio: string | null
  verification_status: ProviderVerificationStatus
  verified_at: string | null
  rejection_reason: string | null
  base_address: string | null
  base_latitude: number | null
  base_longitude: number | null
  service_radius_km: number | null
  rating_average: number
  rating_count: number
  completed_orders_count: number
  created_at: string
  updated_at: string
}

/**
 * GET /providers/me dan POST /providers/apply. `documents` tanpa URL berkas (bucket privat), terbaru dulu.
 * `missing_documents` kosong kalau tidak ada yang sedang diajukan.
 */
export interface ProviderDetail extends ProviderProfile {
  documents: KycDocument[]
  missing_documents: RequiredDocument[]
}

/** POST /providers/me/kyc-documents. */
export interface KycUploadResult {
  document: KycDocument
  verification_status: ProviderVerificationStatus
  missing_documents: RequiredDocument[]
}

/** Body POST /providers/apply dan PATCH /providers/me. String kosong dikirim null. */
export interface ProviderProfileInput {
  business_name?: string | null
  bio?: string | null
  base_address?: string | null
  base_latitude?: number
  base_longitude?: number
  service_radius_km?: number
}

export interface ApplyProviderInput extends ProviderProfileInput {
  provider_type: ProviderType
}
