import { getErrorMessage } from "@/lib/error-messages"
import type { DisputeDetail } from "@/types/api/dispute"

// Aturan bukti komplain dari backend (disputes.service.ts, D80, usulan D148, usulan D297).
// Jenis dan jumlah dicerminkan di sini hanya untuk kenyamanan (FE12); server tetap penentu lewat
// magic bytes dan DISPUTE_EVIDENCE_LIMIT_REACHED. Batas ukuran `dispute_evidence_max_size_mb` dibaca dari
// GET /settings (usulan D332, menutup H181) hanya untuk teks; penolakannya tetap 413 dari server.

/** Cermin konstanta backend DISPUTE_EVIDENCE_MAX_PER_PARTY (config/constants.ts), bukan setting. */
export const EVIDENCE_MAX_PER_PARTY = 5

const TYPES = new Set(["image/jpeg", "image/png", "application/pdf"])
const EXTENSIONS = /\.(jpe?g|png|pdf)$/i

/** Nilai `accept` untuk <input type=file>: MIME dan ekstensi, karena sebagian HP hanya mengenal salah satunya. */
export const EVIDENCE_ACCEPT = "image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf"

/** Saringan awal di client. Berkas yang lolos tetap bisa ditolak server (422 UNSUPPORTED_FILE_TYPE). */
export function isAcceptedEvidence(file: { name: string; type: string }): boolean {
  return file.type ? TYPES.has(file.type) : EXTENSIONS.test(file.name)
}

/** Sisa jatah bukti pemanggil di komplain ini. */
export function evidenceLeft(dispute: Pick<DisputeDetail, "evidences">, userId: string): number {
  return Math.max(0, EVIDENCE_MAX_PER_PARTY - dispute.evidences.filter((e) => e.uploaded_by_user_id === userId).length)
}

/** Teks di area unggah. Sebelum GET /settings termuat, tanpa angka. */
export const evidenceHint = (maxMb: number | undefined) => (maxMb ? `JPG, PNG, atau PDF, maksimal ${maxMb} MB` : "JPG, PNG, atau PDF")

/** Pesan 413 yang menyebut batasnya (H181). */
export const tooLargeMessage = (maxMb: number | undefined) =>
  maxMb ? `Berkas melebihi ${maxMb} MB. Pilih berkas yang lebih kecil.` : getErrorMessage("PAYLOAD_TOO_LARGE")
