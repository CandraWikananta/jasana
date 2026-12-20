import type { KycDocument, KycDocumentType } from "@/types/api/admin"
import type { ProviderDetail, ProviderType, RequiredDocument } from "@/types/api/provider"

// Aturan pendaftaran penyedia dari backend (providers.service.ts, kyc.service.ts, kyc-rules.ts, D46, D47).
// Semua tampilan diturunkan dari GET /providers/me, tidak dari state lokal, supaya putusan admin dan
// perubahan dari tab lain selalu tercermin.

/**
 * Tampilan /usaha/daftar per status. Tidak ada tombol "kirim" di backend: DRAFT menjadi PENDING sendiri
 * begitu dokumen wajib lengkap. REJECTED wajib apply ulang (kembali DRAFT) sebelum unggah dokumen baru.
 */
export type RegistrationView = "form" | "documents" | "pending" | "rejected" | "verified" | "suspended"

export function registrationView(provider: ProviderDetail | null): RegistrationView {
  if (!provider) return "form"
  switch (provider.verification_status) {
    case "DRAFT":
      return "documents"
    case "PENDING":
      return "pending"
    case "REJECTED":
      return "rejected"
    case "VERIFIED":
      return "verified"
    case "SUSPENDED":
      return "suspended"
  }
}

/** Dua jenis yang hanya sah untuk usaha BUSINESS (kyc-rules.ts BUSINESS_DOCUMENT_TYPES). */
export const BUSINESS_DOCUMENT_TYPES = ["NPWP", "BUSINESS_LICENSE"] as const satisfies readonly KycDocumentType[]
export type BusinessDocumentType = (typeof BUSINESS_DOCUMENT_TYPES)[number]

export const isBusinessDocument = (type: KycDocumentType): type is BusinessDocumentType =>
  (BUSINESS_DOCUMENT_TYPES as readonly KycDocumentType[]).includes(type)

/** Satu isian unggah di langkah dokumen. Slot `business` menerima NPWP atau izin usaha, salah satu. */
export interface DocumentSlot {
  id: "KTP" | "SELFIE_KTP" | "business" | "CERTIFICATE"
  types: readonly KycDocumentType[]
  /** Kunci `missing_documents` yang ditutup slot ini; null untuk sertifikat (pelengkap, usulan D355). */
  requirement: RequiredDocument | null
}

const KTP: DocumentSlot = { id: "KTP", types: ["KTP"], requirement: "KTP" }
const SELFIE: DocumentSlot = { id: "SELFIE_KTP", types: ["SELFIE_KTP"], requirement: "SELFIE_KTP" }
const BUSINESS: DocumentSlot = { id: "business", types: BUSINESS_DOCUMENT_TYPES, requirement: "NPWP_OR_BUSINESS_LICENSE" }
const CERTIFICATE: DocumentSlot = { id: "CERTIFICATE", types: ["CERTIFICATE"], requirement: null }

/** Dokumen per tipe usaha (D46): INDIVIDUAL KTP dan swafoto, BUSINESS ditambah NPWP atau izin usaha. */
export function documentSlots(type: ProviderType): DocumentSlot[] {
  return type === "BUSINESS" ? [KTP, SELFIE, BUSINESS, CERTIFICATE] : [KTP, SELFIE, CERTIFICATE]
}

/**
 * Dokumen putaran ini yang sudah masuk untuk slot itu. Hanya status PENDING yang dihitung backend:
 * dokumen putaran yang ditolak tetap tersimpan sebagai REJECTED dan tidak melengkapi pengajuan ulang.
 * `documents` sudah terurut terbaru dulu.
 */
export function uploadedFor(slot: DocumentSlot, documents: readonly KycDocument[]): KycDocument | undefined {
  return documents.find((doc) => doc.status === "PENDING" && slot.types.includes(doc.document_type))
}

/** Dokumen putaran yang ditolak (untuk tampilan REJECTED): yang berstatus REJECTED, terbaru dulu. */
export const rejectedDocuments = (documents: readonly KycDocument[]) => documents.filter((doc) => doc.status === "REJECTED")

/** Isian lokasi dan radius belum lengkap, jadi jasanya tidak akan pernah muncul di pencarian (D98). */
export const lacksServiceArea = (provider: Pick<ProviderDetail, "base_latitude" | "base_longitude" | "service_radius_km">) =>
  provider.base_latitude === null || provider.base_longitude === null || provider.service_radius_km === null

// ---------------------------------------------------------------------------
// Naik tipe (D47)
// ---------------------------------------------------------------------------

export type UpgradeState =
  | { kind: "business" }
  /** Perorangan tanpa pengajuan berjalan. `rejection` dari pengajuan terakhir yang ditolak, kalau ada. */
  | { kind: "idle"; rejection: { note: string | null; at: string } | null }
  /** Pengajuan tercatat tapi NPWP atau izin usaha belum masuk (unggah gagal setelah pengajuan dicatat). */
  | { kind: "needs-document" }
  | { kind: "in-review" }

/**
 * Status naik tipe dari GET /providers/me. Alasan penolakan tidak disimpan di profil, hanya sebagai
 * catatan dokumen NPWP atau izin usaha yang ditolak (admin-providers.service.ts decideTypeUpgrade, usulan
 * D353). Dokumen yang diperiksa sebelum usaha terverifikasi milik pendaftaran awal, jadi tidak dihitung.
 */
export function upgradeState(provider: ProviderDetail): UpgradeState {
  if (provider.provider_type === "BUSINESS") return { kind: "business" }
  if (provider.requested_provider_type === "BUSINESS") {
    return provider.missing_documents.includes("NPWP_OR_BUSINESS_LICENSE") ? { kind: "needs-document" } : { kind: "in-review" }
  }
  const verifiedAt = provider.verified_at ? Date.parse(provider.verified_at) : null
  const rejected = provider.documents
    .filter(
      (doc) =>
        doc.status === "REJECTED" &&
        isBusinessDocument(doc.document_type) &&
        doc.reviewed_at !== null &&
        verifiedAt !== null &&
        Date.parse(doc.reviewed_at) > verifiedAt,
    )
    .sort((a, b) => Date.parse(b.reviewed_at!) - Date.parse(a.reviewed_at!))[0]
  return { kind: "idle", rejection: rejected ? { note: rejected.note, at: rejected.reviewed_at! } : null }
}

/**
 * Urutan unggah tombol Kirim (R5): dokumen opsional (sertifikat) lebih dulu, dokumen wajib paling akhir. Backend
 * memindahkan DRAFT ke PENDING begitu dokumen wajib terakhir masuk, jadi unggahan sesudahnya terjadi saat
 * pendaftaran sudah diperiksa admin. Urutan antar dokumen wajib mengikuti urutan isian.
 */
export function uploadOrder<T extends Pick<DocumentSlot, "requirement">>(slots: readonly T[]): T[] {
  return [...slots.filter((slot) => slot.requirement === null), ...slots.filter((slot) => slot.requirement !== null)]
}

/** Isian wajib yang sudah siap: dokumennya sudah di server, atau berkasnya terpilih dan siap dikirim. */
export function requiredReady(
  slots: readonly DocumentSlot[],
  documents: readonly KycDocument[],
  staged: (slot: DocumentSlot["id"]) => boolean,
): { ready: number; total: number } {
  const required = slots.filter((slot) => slot.requirement !== null)
  return { ready: required.filter((slot) => uploadedFor(slot, documents) || staged(slot.id)).length, total: required.length }
}
