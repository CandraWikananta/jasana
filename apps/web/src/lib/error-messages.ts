import type { ErrorCode } from "@jasana/shared"
import { formatDurasi } from "./format"

// PRD Frontend Lampiran A. Record memaksa setiap kode di @jasana/shared punya pesan,
// termasuk kode Fase 2 sampai 10 yang belum tercatat di Lampiran A.
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_ERROR: "Ada isian yang belum sesuai. Periksa lagi yang ditandai.",
  UNAUTHORIZED: "Sesimu sudah berakhir. Silakan masuk lagi.",
  EMAIL_NOT_VERIFIED: "Verifikasi emailmu dulu untuk melanjutkan.",
  FORBIDDEN_ACTOR: "Kamu tidak bisa melakukan aksi ini pada pesanan ini.",
  NOT_ASSIGNED_WORKER: "Hanya penanggung jawab pesanan ini yang bisa melakukan aksi ini.",
  NOT_ORDER_PARTICIPANT: "Kamu bukan peserta pesanan ini.",
  NOT_FOUND: "Data tidak ditemukan.",
  ORDER_TRANSITION_NOT_ALLOWED: "Status pesanan sudah berubah. Halaman diperbarui.",
  ORDER_ALREADY_CLAIMED: "Pesanan ini sudah diambil.",
  RESPONSE_DEADLINE_PASSED: "Waktu untuk merespons pesanan ini sudah habis.",
  PAYMENT_DEADLINE_PASSED: "Batas waktu pembayaran sudah lewat.",
  WORKER_HAS_INFLIGHT_ORDER: "Pekerja ini sedang mengerjakan pesanan lain. Pilih pekerja lain.",
  WORKER_SCHEDULE_CONFLICT: "Jadwal pekerja ini bentrok dengan pesanan lain. Pilih pekerja lain.",
  WORKER_NOT_ASSIGNABLE: "Pekerja ini sedang tidak bisa ditugaskan.",
  WORKER_NOT_MAPPED_TO_LISTING: "Pekerja ini belum dipetakan ke jasa ini.",
  CREW_NOT_ALLOWED_FOR_MODE: "Pendamping hanya bisa ditambahkan pada pesanan terjadwal.",
  PROVIDER_HAS_NO_ACTIVE_WORKER: "Usahamu harus punya minimal satu pekerja aktif yang bisa ditugaskan.",
  PROVIDER_STATE_CONFLICT: "Status pengajuan usahamu sudah berubah. Halaman diperbarui.",
  WORKER_MEMBERSHIP_CONFLICT: "Kamu masih tercatat aktif di usaha lain, atau lamaranmu sudah pernah diproses.",
  LISTING_HAS_NO_WORKER: "Jasa ini belum bisa ditayangkan karena belum ada pekerja yang dipetakan.",
  LISTING_NOT_AVAILABLE: "Jasa ini sedang tidak tersedia.",
  LISTING_HAS_ACTIVE_ORDERS: "Jasa ini masih punya pesanan yang belum selesai, jadi belum bisa dihapus.",
  ORDER_ALREADY_PAID: "Pesanan ini sudah dibayar.",
  MESSAGE_WINDOW_CLOSED: "Percakapan untuk pesanan ini sudah ditutup.",
  DISPUTE_ALREADY_EXISTS: "Pesanan ini sudah punya komplain.",
  DISPUTE_WINDOW_CLOSED: "Batas waktu mengajukan komplain sudah lewat.",
  ATTRIBUTE_VALIDATION_FAILED: "Ada spesifikasi jasa yang belum sesuai. Periksa lagi yang ditandai.",
  OPTION_NOT_OFFERED: "Pilihan ini tidak dilayani penyedia. Pilih yang lain.",
  UNSUPPORTED_FILE_TYPE: "Jenis berkas tidak didukung. Gunakan JPG, PNG, atau PDF.",
  STORAGE_UPLOAD_FAILED: "Berkas gagal diunggah. Coba lagi.",
  CHECKIN_OUT_OF_RADIUS: "Kamu masih di luar radius lokasi. Dekati alamat lalu coba lagi.",
  VERIFICATION_CODE_INVALID: "Kode salah.",
  VERIFICATION_CODE_EXPIRED: "Kode sudah kedaluwarsa. Minta pelanggan membuat kode baru.",
  VERIFICATION_LOCKED: "Terlalu banyak percobaan. Coba lagi setelah waktu tunggu selesai.",
  INSUFFICIENT_BALANCE: "Saldo tersedia tidak cukup.",
  WITHDRAWAL_BELOW_MINIMUM: "Nominal di bawah batas minimum penarikan.",
  WITHDRAWAL_STATE_CONFLICT: "Status pencairan ini sudah berubah. Halaman diperbarui.",
  REFUND_STATE_CONFLICT: "Status pengembalian dana ini sudah berubah. Halaman diperbarui.",
  DISPUTE_STATE_CONFLICT: "Status komplain ini sudah berubah. Halaman diperbarui.",
  DISPUTE_EVIDENCE_LIMIT_REACHED: "Kamu sudah mengunggah bukti sebanyak batas maksimal.",
  TOKEN_INVALID: "Link tidak valid. Minta link baru.",
  TOKEN_EXPIRED: "Link sudah kedaluwarsa. Minta link baru.",
  TOKEN_ALREADY_USED: "Link ini sudah pernah dipakai.",
  TAXONOMY_REQUEST_LIMIT: "Kamu sudah punya 3 usulan yang menunggu. Tunggu salah satunya diputuskan.",
  TAXONOMY_REQUEST_STATE_CONFLICT: "Usulan ini sudah diputuskan.",
  CHAT_SESSION_ENDED: "Percakapan dengan Asisten ini sudah berakhir. Mulai percakapan baru.",
  CHAT_SESSION_ALREADY_CLAIMED: "Percakapan ini sudah tersimpan ke akun.",
  REVIEW_NOT_ALLOWED: "Ulasan hanya bisa diberikan untuk pesanan yang sudah selesai.",
  REVIEW_WINDOW_CLOSED: "Batas waktu memberi ulasan sudah lewat.",
  REVIEW_ALREADY_EXISTS: "Kamu sudah memberi ulasan untuk pesanan ini.",
  REVIEW_ALREADY_REPLIED: "Ulasan ini sudah dibalas.",
  SETTING_CONFLICTS_WITH_DATA: "Nilai ini bertentangan dengan data yang sudah ada.",
  GUEST_CHAT_LIMIT_REACHED: "Batas percakapan tamu sudah tercapai. Daftar gratis untuk melanjutkan.",
  RATE_LIMIT_EXCEEDED: "Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.",
  GEMINI_UNAVAILABLE: "Asisten sedang tidak tersedia. Kamu tetap bisa mencari lewat kolom pencarian.",
  PAYMENT_GATEWAY_ERROR: "Layanan pembayaran sedang bermasalah. Coba lagi beberapa saat.",
  EMAIL_DELIVERY_FAILED: "Email belum terkirim. Sistem akan mencoba lagi.",
  CHATBOT_TEMPORARILY_UNAVAILABLE: "Asisten sedang tidak tersedia. Kamu tetap bisa mencari lewat kolom pencarian.",
  INVALID_JSON: "Permintaan tidak bisa diproses. Muat ulang halaman lalu coba lagi.",
  PAYLOAD_TOO_LARGE: "Berkas melebihi batas ukuran. Pilih berkas yang lebih kecil.",
  CORS_ORIGIN_NOT_ALLOWED: "Permintaan ditolak server.",
  SERVICE_UNAVAILABLE: "Layanan sedang tidak tersedia. Coba lagi beberapa saat.",
  INTERNAL_ERROR: "Terjadi kesalahan di server. Coba lagi beberapa saat.",
}

export const UNKNOWN_ERROR_MESSAGE = "Terjadi kesalahan. Coba lagi."

export function getErrorMessage(code: string | null | undefined): string {
  if (code && Object.hasOwn(ERROR_MESSAGES, code)) return ERROR_MESSAGES[code as ErrorCode]
  if (code && process.env.NODE_ENV === "development") console.warn(`Kode error tidak dikenal: ${code}`)
  return UNKNOWN_ERROR_MESSAGE
}

/**
 * Kode yang sama dengan sudut pandang berbeda: pesan umumnya ditulis untuk pemilik yang memilih pekerja
 * ("Pilih pekerja lain"). Saat pekerja sendiri yang mengambil tawaran atau menyalakan toggle, kalimatnya
 * tentang dirinya.
 */
const SELF_WORKER_MESSAGES: Partial<Record<ErrorCode, string>> = {
  WORKER_HAS_INFLIGHT_ORDER: "Kamu sedang mengerjakan pesanan lain. Selesaikan dulu sebelum mengambil tawaran baru.",
  WORKER_SCHEDULE_CONFLICT: "Jadwalmu bentrok dengan pesanan lain.",
  WORKER_NOT_ASSIGNABLE: "Pemilik usaha belum mengaktifkan penugasan untukmu.",
  WORKER_NOT_MAPPED_TO_LISTING: "Kamu belum dipetakan ke jasa ini oleh pemilik usaha.",
}

export function getSelfWorkerErrorMessage(code: string | null | undefined): string {
  if (code && Object.hasOwn(SELF_WORKER_MESSAGES, code)) return SELF_WORKER_MESSAGES[code as ErrorCode]!
  return getErrorMessage(code)
}

/** Kode yang pesan umumnya ditulis untuk pemilik usaha atau client, dari sudut pandang admin (W7a). */
const ADMIN_MESSAGES: Partial<Record<ErrorCode, string>> = {
  PROVIDER_STATE_CONFLICT: "Pengajuan ini sudah diproses atau datanya belum lengkap. Halaman diperbarui.",
  WORKER_MEMBERSHIP_CONFLICT: "Pemohon masih pekerja aktif di usaha lain, jadi pengajuannya belum bisa disetujui.",
  ORDER_TRANSITION_NOT_ALLOWED: "Status pesanan ini sudah berubah atau belum dibayar lunas. Halaman diperbarui.",
  TAXONOMY_REQUEST_STATE_CONFLICT: "Usulan ini sudah diputus sebelumnya. Halaman diperbarui.",
}

export function getAdminErrorMessage(code: string | null | undefined): string {
  if (code && Object.hasOwn(ADMIN_MESSAGES, code)) return ADMIN_MESSAGES[code as ErrorCode]!
  return getErrorMessage(code)
}

/** Aksi di Kelola pekerja (W4c) dan lamaran pekerja. */
export type WorkforceAction = "approve" | "reject" | "remove" | "assignments" | "listings" | "apply"

/**
 * Kelola pekerja dari sudut pandang pemilik, dan lamaran dari sudut pandang pelamar (usulan D baru W4c).
 * Pesan bawaan WORKER_HAS_INFLIGHT_ORDER ditulis untuk memilih penanggung jawab ("Pilih pekerja lain"), dan
 * LISTING_HAS_NO_WORKER untuk menayangkan jasa, jadi keduanya salah arti di sini.
 */
const WORKFORCE_MESSAGES: Record<WorkforceAction, Partial<Record<ErrorCode, string>>> = {
  approve: {
    WORKER_MEMBERSHIP_CONFLICT: "Pelamar ini sudah bergabung ke usaha lain atau lamarannya sudah diproses. Daftar diperbarui.",
    PROVIDER_STATE_CONFLICT: "Usahamu belum bertipe usaha dengan pekerja, jadi lamaran belum bisa disetujui.",
  },
  reject: {
    WORKER_MEMBERSHIP_CONFLICT: "Lamaran ini sudah diproses. Daftar diperbarui.",
  },
  remove: {
    WORKER_HAS_INFLIGHT_ORDER:
      "Pekerja ini masih memegang pesanan yang berjalan, sebagai penanggung jawab atau pendamping. Keluarkan setelah pesanannya selesai.",
    PROVIDER_HAS_NO_ACTIVE_WORKER: "Pekerja ini satu-satunya yang bisa ditugaskan. Aktifkan penugasan pekerja lain dulu.",
    LISTING_HAS_NO_WORKER: "Ada jasa tayang yang hanya dikerjakan pekerja ini. Petakan pekerja lain ke jasa itu dulu, atau nonaktifkan jasanya.",
    WORKER_MEMBERSHIP_CONFLICT: "Pekerja ini sudah tidak aktif, atau ini barismu sendiri sebagai pemilik. Daftar diperbarui.",
  },
  assignments: {
    PROVIDER_HAS_NO_ACTIVE_WORKER: "Usahamu harus punya minimal satu pekerja aktif yang bisa ditugaskan, jadi penugasan pekerja ini belum bisa dimatikan.",
    WORKER_MEMBERSHIP_CONFLICT: "Pekerja ini sudah tidak aktif. Daftar diperbarui.",
  },
  listings: {
    LISTING_HAS_NO_WORKER: "Ada jasa tayang yang akan tanpa pekerja. Petakan pekerja lain ke jasa itu dulu, atau biarkan tetap dicentang.",
    WORKER_MEMBERSHIP_CONFLICT: "Pekerja ini sudah tidak aktif. Daftar diperbarui.",
  },
  apply: {
    WORKER_MEMBERSHIP_CONFLICT: "Kamu masih tercatat aktif di usaha lain, atau lamaranmu ke usaha ini masih menunggu keputusan pemilik.",
    PROVIDER_STATE_CONFLICT: "Usaha ini sedang tidak menerima pekerja baru.",
    NOT_FOUND: "Usaha ini sudah tidak tersedia.",
  },
}

export function getWorkforceErrorMessage(code: string | null | undefined, action: WorkforceAction): string {
  const messages = WORKFORCE_MESSAGES[action]
  if (code && Object.hasOwn(messages, code)) return messages[code as ErrorCode]!
  return getErrorMessage(code)
}

/**
 * Pesan 401 khusus halaman masuk. Lampiran A memetakan UNAUTHORIZED ke "Sesimu sudah berakhir",
 * yang salah arti untuk kredensial keliru. Akun nonaktif juga 401 dengan kode yang sama, dan
 * sengaja tidak dibedakan supaya status akun tidak bocor.
 */
export const LOGIN_UNAUTHORIZED_MESSAGE = "Email, nomor ponsel, atau kata sandi salah. Periksa lagi lalu coba masuk."

/**
 * Pesan 429 khusus halaman masuk; diikuti retryAfterMessage, atau ajakan menunggu kalau tanpa Retry-After.
 * Sejak usulan D376 hanya percobaan yang gagal dihitung, jadi kalimatnya menyebut "gagal".
 */
export const LOGIN_RATE_LIMITED_MESSAGE = "Terlalu banyak percobaan masuk yang gagal."

/** 429 daftar akun: batas per jaringan, bukan per orang (usulan D376), jadi kalimatnya menyebut jaringan. */
export const REGISTER_RATE_LIMITED_MESSAGE = "Terlalu banyak pendaftaran dari jaringan ini."

/** 429 ganti kata sandi: batas per akun (usulan D377). */
export const CHANGE_PASSWORD_RATE_LIMITED_MESSAGE = "Terlalu banyak percobaan ganti kata sandi."

/** Awal kalimat 429 ditambah kapan bisa dicoba lagi, atau ajakan menunggu kalau Retry-After tidak terbaca. */
export function rateLimitedMessage(lead: string, retryAfterSeconds: number | null): string {
  return `${lead} ${retryAfterMessage(retryAfterSeconds) ?? "Tunggu sebentar lalu coba lagi."}`
}

/**
 * Awal kalimat 429 di luar halaman masuk, saat Retry-After terbaca. Tanpa Retry-After dipakai pesan
 * RATE_LIMIT_EXCEEDED dari peta, yang sudah mengajak menunggu, supaya "coba lagi" tidak dobel.
 */
export const RATE_LIMITED_MESSAGE = "Terlalu banyak permintaan."

/** 429 saat mengirim pesan dalam order (Matriks 3.2). */
export const ORDER_MESSAGE_RATE_LIMITED_MESSAGE = "Terlalu banyak pesan. Tunggu sebentar."

/** "Coba lagi dalam N menit" (atau jam: ganti email dibatasi per hari) untuk 429 yang membawa Retry-After (PRD Frontend 7.2). */
export function retryAfterMessage(seconds: number | null): string | null {
  if (seconds === null || seconds <= 0) return null
  if (seconds < 60) return `Coba lagi dalam ${seconds} detik.`
  return `Coba lagi dalam ${formatDurasi(Math.ceil(seconds / 60))}.`
}

/**
 * Pesan formulir pesan (PRD Frontend 5.3) yang tidak cukup dari peta kode. LISTING_NOT_AVAILABLE
 * dipakai backend untuk beberapa sebab: kalimatnya dipilih dari `details` sebab (usulan D385, H164),
 * dengan cadangan per mode (usulan D278) kalau sebabnya tidak ada atau tidak dikenal.
 * Batas waktu terdekat D106 tidak diekspos server, jadi angkanya tidak ditulis (aturan web 6, calon H163).
 */
export const ORDER_FORM_ERRORS = {
  schedulePast: "Pilih tanggal dan jam yang belum lewat.",
  scheduleTooSoon: "Waktu ini terlalu dekat. Pilih waktu yang lebih jauh supaya pesanan sempat diterima dan dibayar.",
  notAvailableScheduled: "Lokasi ini di luar jangkauan penyedia, atau jasanya sedang tidak tersedia. Coba alamat lain.",
  notAvailableNow: "Belum ada pekerja yang bisa datang sekarang. Coba pesan Terjadwal atau coba lagi nanti.",
  outOfRadius: "Lokasi ini di luar jangkauan penyedia. Coba alamat lain.",
  taxonomyInactive: "Jenis jasa ini sedang tidak tersedia untuk dipesan. Cari jasa serupa di pencarian.",
  scheduledNotSupported: "Jasa ini tidak menerima pesanan Terjadwal. Pilih Sekarang.",
  nowNotSupported: "Jasa ini tidak menerima pesanan Sekarang. Pilih Terjadwal.",
  listingInactive: "Jasa ini sedang tidak tersedia. Cari jasa serupa di pencarian.",
  ownListing: "Ini jasa usahamu sendiri, jadi tidak bisa dipesan dari akun ini.",
  targetGone: "Alamat atau jasa ini sudah tidak ada. Data sudah dimuat ulang, periksa lagi pilihanmu.",
  addressUnusable: "Alamat ini tidak bisa dipakai. Pilih alamat lain.",
  optionInvalid: "Periksa lagi pilihan ini.",
} as const
