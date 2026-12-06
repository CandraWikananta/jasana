import {
  Ban,
  CircleCheck,
  CirclePause,
  CircleX,
  Eye,
  EyeOff,
  FilePen,
  GitMerge,
  Gavel,
  Hourglass,
  LogOut,
  Mail,
  MailCheck,
  MailX,
  Search,
  Send,
  ShieldCheck,
  ShieldX,
  Undo2,
} from "lucide-react"
import type { OrderActorType } from "@jasana/shared"
import type { DisputeDecision, KycDocumentStatus, KycDocumentType } from "@/types/api/admin"
import type { ProviderVerificationStatus } from "@/types/api/auth"
import type {
  DisputeStatus,
  EmailDeliveryStatus,
  ListingStatus,
  MembershipStatus,
  PayoutBankCode,
  RefundStatus,
  TaxonomyRequestStatus,
  TaxonomyRequestType,
  WalletTransactionType,
  WithdrawalStatus,
} from "@/types/api/enums"
import type { AttributeDataType, AttributeRole, PricingMode } from "@/types/api/catalog"
import type { DisputeCategory } from "@/types/api/dispute"
import type { PriceUnit, SearchSort } from "@/types/api/listing"
import type { ProviderType } from "@/types/api/provider"
import type { StatusMeta } from "./order-status"

// Satu-satunya tabel label enum non-order (Design System 7.2). Label status order di order-status.ts.
// Record memaksa setiap nilai enum punya label. Pola nada DS 7.2: menunggu = warning, berhasil =
// success, gagal atau ditolak = destructive, dibatalkan atau berakhir = neutral.

/** Akhiran harga: `Mulai Rp50.000 / jam`. PER_JOB tanpa akhiran. */
export const PRICE_UNIT_SUFFIX: Record<PriceUnit, string> = {
  PER_JOB: "",
  PER_HOUR: "/ jam",
  PER_UNIT: "/ unit",
}

export const SORT_LABEL: Record<SearchSort, string> = {
  rating: "Rating tertinggi",
  popular: "Paling populer",
  price_asc: "Harga terendah",
  price_desc: "Harga tertinggi",
  distance: "Terdekat",
}

export const PROVIDER_TYPE_LABEL: Record<ProviderType, string> = {
  INDIVIDUAL: "Perorangan",
  BUSINESS: "Usaha",
}

/** Label tipe usaha untuk pemiliknya sendiri (pendaftaran dan profil usaha, D46): menyebut bedanya. */
export const PROVIDER_TYPE_OWNER_LABEL: Record<ProviderType, string> = {
  INDIVIDUAL: "Perorangan",
  BUSINESS: "Usaha dengan pekerja",
}

/**
 * Pelaku perubahan status order, dari sisi pihak ketiga (glosarium DS 9.2). Penampil yang sama
 * dengan pelakunya disebut "kamu" oleh pemanggil.
 */
export const ORDER_ACTOR_LABEL: Record<OrderActorType, string> = {
  CLIENT: "pelanggan",
  PROVIDER: "penyedia",
  WORKER: "penanggung jawab",
  ADMIN: "admin",
  SYSTEM: "sistem",
}

/** Status verifikasi usaha. */
export const VERIFICATION_STATUS_META: Record<ProviderVerificationStatus, StatusMeta> = {
  DRAFT: { label: "Draf", tone: "neutral", icon: FilePen },
  PENDING: { label: "Menunggu verifikasi", tone: "warning", icon: Hourglass },
  VERIFIED: { label: "Terverifikasi", tone: "success", icon: ShieldCheck },
  REJECTED: { label: "Ditolak", tone: "destructive", icon: CircleX },
  SUSPENDED: { label: "Ditangguhkan", tone: "destructive", icon: ShieldX },
}

export const MEMBERSHIP_STATUS_META: Record<MembershipStatus, StatusMeta> = {
  PENDING: { label: "Pelamar", tone: "warning", icon: Hourglass },
  ACTIVE: { label: "Aktif", tone: "success", icon: CircleCheck },
  REJECTED: { label: "Ditolak", tone: "neutral", icon: CircleX },
  RESIGNED: { label: "Keluar", tone: "neutral", icon: LogOut },
}

export const LISTING_STATUS_META: Record<ListingStatus, StatusMeta> = {
  DRAFT: { label: "Draf", tone: "neutral", icon: FilePen },
  ACTIVE: { label: "Tayang", tone: "success", icon: Eye },
  INACTIVE: { label: "Nonaktif", tone: "neutral", icon: EyeOff },
  SUSPENDED: { label: "Ditangguhkan admin", tone: "destructive", icon: ShieldX },
}

export const TAXONOMY_REQUEST_STATUS_META: Record<TaxonomyRequestStatus, StatusMeta> = {
  PENDING: { label: "Menunggu", tone: "warning", icon: Hourglass },
  APPROVED: { label: "Disetujui", tone: "success", icon: CircleCheck },
  REJECTED: { label: "Ditolak", tone: "destructive", icon: CircleX },
  MERGED: { label: "Sudah ada", tone: "info", icon: GitMerge },
}

/**
 * Usulan D baru (W7b): istilah katalog di UI admin. Glosarium 9.2 melarang "atribut" dan "taksonomi",
 * jadi atribut disebut "isian", SPEC "Spesifikasi", OPTION "Pilihan", nilai options "nilai".
 */
export const TAXONOMY_REQUEST_TYPE_LABEL: Record<TaxonomyRequestType, string> = {
  NEW_SUBCATEGORY: "Jenis jasa baru",
  NEW_ATTRIBUTE: "Isian baru",
  NEW_ATTRIBUTE_OPTION: "Nilai pilihan baru",
}

export const CATALOG_STATUS_META: Record<"ACTIVE" | "INACTIVE", StatusMeta> = {
  ACTIVE: { label: "Aktif", tone: "success", icon: Eye },
  INACTIVE: { label: "Nonaktif", tone: "neutral", icon: EyeOff },
}

/** Tampilan ulasan di halaman jasa (is_visible, H183). Disembunyikan = keputusan admin, bukan galat. */
export const REVIEW_VISIBILITY_META: Record<"VISIBLE" | "HIDDEN", StatusMeta> = {
  VISIBLE: { label: "Tampil", tone: "success", icon: Eye },
  HIDDEN: { label: "Disembunyikan", tone: "neutral", icon: EyeOff },
}

export const ATTRIBUTE_ROLE_LABEL: Record<AttributeRole, string> = {
  SPEC: "Spesifikasi",
  OPTION: "Pilihan",
}

export const ATTRIBUTE_TYPE_LABEL: Record<AttributeDataType, string> = {
  TEXT: "Teks",
  NUMBER: "Angka",
  BOOLEAN: "Ya atau tidak",
  SELECT: "Pilih satu",
  MULTISELECT: "Pilih beberapa",
  DATE: "Tanggal",
}

export const PRICING_MODE_LABEL: Record<PricingMode, string> = {
  NONE: "Tanpa harga",
  FLAT_PER_OPTION: "Harga per nilai",
  PER_UNIT: "Harga per unit",
}

// DS 7.2 hanya menyebut OPEN, UNDER_REVIEW, dan RESOLVED_*. CLOSED ada di enum backend dan diberi
// label "Ditutup". Putusan: dana dilepas dan sebagian = success, refund penuh = neutral.
export const DISPUTE_STATUS_META: Record<DisputeStatus, StatusMeta> = {
  OPEN: { label: "Dibuka", tone: "warning", icon: Hourglass },
  UNDER_REVIEW: { label: "Ditinjau admin", tone: "info", icon: Search },
  RESOLVED_RELEASE: { label: "Diputus", tone: "success", icon: Gavel },
  RESOLVED_PARTIAL: { label: "Diputus", tone: "success", icon: Gavel },
  RESOLVED_REFUND: { label: "Diputus", tone: "neutral", icon: Gavel },
  CLOSED: { label: "Ditutup", tone: "neutral", icon: CirclePause },
}

/** Kategori komplain (usulan D296). Kode mentah tidak pernah tampil (DS 9.2, D292). */
export const DISPUTE_CATEGORY_LABEL: Record<DisputeCategory, string> = {
  WORK_NOT_DONE: "Pekerjaan tidak dikerjakan",
  POOR_QUALITY: "Hasil kurang baik",
  PROVIDER_NO_SHOW: "Penyedia tidak datang",
  CLIENT_NO_SHOW: "Pelanggan tidak ada di lokasi",
  PAYMENT_ISSUE: "Masalah pembayaran",
  OTHER: "Lainnya",
}

/** Alasan yang ditawarkan per pihak (usulan D296): pihak tidak mengadukan ketidakhadirannya sendiri. */
export function disputeCategoriesFor(side: "CLIENT" | "PROVIDER"): DisputeCategory[] {
  const all = Object.keys(DISPUTE_CATEGORY_LABEL) as DisputeCategory[]
  return all.filter((c) => c !== (side === "CLIENT" ? "CLIENT_NO_SHOW" : "PROVIDER_NO_SHOW"))
}

export const WITHDRAWAL_STATUS_META: Record<WithdrawalStatus, StatusMeta> = {
  REQUESTED: { label: "Menunggu persetujuan", tone: "warning", icon: Hourglass },
  APPROVED: { label: "Disetujui", tone: "warning", icon: CircleCheck },
  DISBURSING: { label: "Sedang dikirim", tone: "warning", icon: Send },
  COMPLETED: { label: "Berhasil", tone: "success", icon: CircleCheck },
  REJECTED: { label: "Ditolak", tone: "destructive", icon: CircleX },
  FAILED: { label: "Gagal", tone: "destructive", icon: CircleX },
  REVERSED: { label: "Dibatalkan, saldo dikembalikan", tone: "neutral", icon: Undo2 },
}

/** Jenis baris riwayat saldo (usulan D331, glosarium DS 9.2). Kode enum tidak pernah tampil. */
export const LEDGER_TYPE_LABEL: Record<WalletTransactionType, string> = {
  ESCROW_HOLD: "Dana ditahan",
  ESCROW_RELEASE: "Dana cair",
  WITHDRAWAL: "Pencairan",
  WITHDRAWAL_REVERSAL: "Pencairan dikembalikan",
  REFUND_DEDUCTION: "Pengembalian dana ke pelanggan",
  ADJUSTMENT: "Penyesuaian admin",
}

/** Bank tujuan pencairan (D137). Urutan ini urutan pilihan di formulir. */
export const BANK_LABEL: Record<PayoutBankCode, string> = {
  ID_BCA: "BCA",
  ID_BNI: "BNI",
  ID_BRI: "BRI",
  ID_MANDIRI: "Mandiri",
  ID_PERMATA: "Permata",
  ID_BSI: "BSI",
}

export const REFUND_STATUS_META: Record<RefundStatus, StatusMeta> = {
  REQUESTED: { label: "Diajukan", tone: "warning", icon: Hourglass },
  PROCESSING: { label: "Diproses", tone: "warning", icon: Send },
  COMPLETED: { label: "Berhasil", tone: "success", icon: CircleCheck },
  FAILED: { label: "Gagal", tone: "destructive", icon: Ban },
}

/** Metode bayar dari invoice Xendit (payments.payment_method, string bebas). Nilai tak dikenal tampil apa adanya. */
export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  FAKE: "Simulasi (uji)",
  EWALLET: "Uang elektronik",
  BANK_TRANSFER: "Transfer bank",
  CREDIT_CARD: "Kartu kredit",
  RETAIL_OUTLET: "Gerai ritel",
  QR_CODE: "QRIS",
}

export const paymentMethodLabel = (method: string | null): string =>
  method === null ? "Tidak diketahui" : (PAYMENT_METHOD_LABELS[method] ?? method)

/** Putusan komplain di area admin (usulan D336). Badge status tetap "Diputus"; filter admin membedakan ketiganya. */
export const DISPUTE_DECISION_LABEL: Record<DisputeDecision, string> = {
  RELEASE: "Lepas dana ke penyedia",
  PARTIAL: "Kembalikan sebagian",
  REFUND: "Kembalikan penuh",
}

/** Pilihan filter status antrean komplain admin, urut alur. CLOSED tidak pernah ditulis backend. */
export const ADMIN_DISPUTE_FILTER: { value: DisputeStatus; label: string }[] = [
  { value: "OPEN", label: "Dibuka" },
  { value: "UNDER_REVIEW", label: "Ditinjau admin" },
  { value: "RESOLVED_RELEASE", label: `Diputus: ${DISPUTE_DECISION_LABEL.RELEASE.toLowerCase()}` },
  { value: "RESOLVED_PARTIAL", label: `Diputus: ${DISPUTE_DECISION_LABEL.PARTIAL.toLowerCase()}` },
  { value: "RESOLVED_REFUND", label: `Diputus: ${DISPUTE_DECISION_LABEL.REFUND.toLowerCase()}` },
]

/** Jenis dokumen verifikasi identitas usaha (usulan D340, glosarium DS 9.2). */
export const KYC_DOCUMENT_LABEL: Record<KycDocumentType, string> = {
  KTP: "KTP",
  SELFIE_KTP: "Swafoto dengan KTP",
  NPWP: "NPWP",
  CERTIFICATE: "Sertifikat",
  BUSINESS_LICENSE: "Izin usaha",
}

export const KYC_DOCUMENT_STATUS_META: Record<KycDocumentStatus, StatusMeta> = {
  PENDING: { label: "Menunggu", tone: "warning", icon: Hourglass },
  APPROVED: { label: "Disetujui", tone: "success", icon: CircleCheck },
  REJECTED: { label: "Ditolak", tone: "destructive", icon: CircleX },
}

/** Status kirim notifikasi email. */
export const EMAIL_DELIVERY_STATUS_META: Record<EmailDeliveryStatus, StatusMeta> = {
  PENDING: { label: "Menunggu dikirim", tone: "warning", icon: Mail },
  SENT: { label: "Terkirim", tone: "success", icon: MailCheck },
  FAILED: { label: "Gagal", tone: "destructive", icon: MailX },
}

/** Untuk galeri /dev/ui. */
export const ENUM_META_GROUPS: { name: string; meta: Record<string, StatusMeta> }[] = [
  { name: "Verifikasi usaha", meta: VERIFICATION_STATUS_META },
  { name: "Keanggotaan pekerja", meta: MEMBERSHIP_STATUS_META },
  { name: "Status jasa", meta: LISTING_STATUS_META },
  { name: "Usulan jenis jasa", meta: TAXONOMY_REQUEST_STATUS_META },
  { name: "Komplain", meta: DISPUTE_STATUS_META },
  { name: "Pencairan", meta: WITHDRAWAL_STATUS_META },
  { name: "Pengembalian dana", meta: REFUND_STATUS_META },
  { name: "Notifikasi email", meta: EMAIL_DELIVERY_STATUS_META },
  { name: "Tampilan ulasan", meta: REVIEW_VISIBILITY_META },
]
