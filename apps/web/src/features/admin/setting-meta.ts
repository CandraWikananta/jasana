import type { SettingKey } from "@/types/api/admin"

/**
 * Label, satuan, dan keterangan parameter sistem untuk UI admin (usulan D baru W7b). Deskripsi di registri backend
 * (`SETTING_REGISTRY.description`) ditulis untuk pengembang dan memakai istilah yang dilarang glosarium DS 9.2
 * (withdrawal, dispute, Available Now, order, listing), jadi teksnya ditulis ulang di sini dan ada dua versi
 * (calon hutang H). Angka (nilai, bawaan, rentang) TIDAK ditulis di sini: selalu dari GET /admin/settings (aturan web 6).
 */
export type SettingGroup = "uang" | "respons" | "lapangan" | "pesan" | "asisten" | "berkas"

export const SETTING_GROUPS: { id: SettingGroup; title: string }[] = [
  { id: "uang", title: "Uang dan pencairan" },
  { id: "respons", title: "Respons dan jadwal pesanan" },
  { id: "lapangan", title: "Pekerja di lapangan" },
  { id: "pesan", title: "Pesan dan jasa" },
  { id: "asisten", title: "Asisten Jasana" },
  { id: "berkas", title: "Berkas dan email" },
]

export interface SettingMeta {
  group: SettingGroup
  label: string
  /** Satuan setelah angka. `rupiah` ditulis sebagai `Rp` di depan angka. */
  unit: "%" | "rupiah" | "meter" | "menit" | "jam" | "hari" | "kali" | "pekerja" | "karakter" | "pesan" | "butir" | "MB"
  hint: string
}

export const SETTING_META: Record<SettingKey, SettingMeta> = {
  platform_fee_percentage: {
    group: "uang",
    label: "Komisi platform",
    unit: "%",
    hint: "Dipotong dari nilai pesanan sebelum dana cair ke penyedia. 0 berarti tanpa komisi.",
  },
  withdrawal_min_amount: {
    group: "uang",
    label: "Minimum pencairan",
    unit: "rupiah",
    hint: "Nominal terkecil satu pengajuan Tarik saldo.",
  },
  withdrawal_admin_fee: {
    group: "uang",
    label: "Biaya admin pencairan",
    unit: "rupiah",
    hint: "Dipotong dari setiap pencairan. Harus lebih kecil dari minimum pencairan.",
  },
  available_now_response_minutes: {
    group: "respons",
    label: "Batas respons pesanan Sekarang",
    unit: "menit",
    hint: "Waktu pekerja untuk mengambil Tawaran pesanan Sekarang.",
  },
  available_now_offer_limit: {
    group: "respons",
    label: "Pekerja yang ditawari",
    unit: "pekerja",
    hint: "Banyaknya pekerja yang menerima Tawaran untuk satu pesanan Sekarang.",
  },
  scheduled_approval_hours: {
    group: "respons",
    label: "Batas respons pesanan Terjadwal",
    unit: "jam",
    hint: "Waktu usaha untuk menerima atau menolak pesanan Terjadwal.",
  },
  payment_window_minutes: {
    group: "respons",
    label: "Batas waktu bayar",
    unit: "menit",
    hint: "Dihitung sejak pesanan diterima usaha.",
  },
  schedule_conflict_buffer_minutes: {
    group: "respons",
    label: "Jeda antar pesanan Terjadwal",
    unit: "menit",
    hint: "Waktu perjalanan satu pekerja di antara dua pesanan Terjadwal. 0 berarti tanpa jeda.",
  },
  settlement_holding_hours: {
    group: "respons",
    label: "Masa dana ditahan",
    unit: "jam",
    hint: "Setelah pesanan selesai, dana ditahan selama ini sebelum cair. Ini juga batas pelanggan mengajukan komplain.",
  },
  review_window_days: {
    group: "respons",
    label: "Batas memberi ulasan",
    unit: "hari",
    hint: "Dihitung sejak pesanan selesai.",
  },
  geolocation_radius_meters: {
    group: "lapangan",
    label: "Radius kedatangan",
    unit: "meter",
    hint: "Jarak terjauh dari alamat pesanan saat pekerja menekan “Saya sudah sampai”.",
  },
  worker_presence_timeout_minutes: {
    group: "lapangan",
    label: "Batas putus sinyal pekerja",
    unit: "menit",
    hint: "Tanpa kabar selama ini, pekerja dianggap tidak siap terima pesanan.",
  },
  verification_max_attempts: {
    group: "lapangan",
    label: "Percobaan kode verifikasi",
    unit: "kali",
    hint: "Batas salah memasukkan kode verifikasi sebelum dikunci sementara.",
  },
  verification_lockout_minutes: {
    group: "lapangan",
    label: "Lama kunci kode verifikasi",
    unit: "menit",
    hint: "Kode tidak bisa dicoba lagi selama ini setelah batas percobaan terlampaui.",
  },
  order_message_max_length: {
    group: "pesan",
    label: "Panjang satu Pesan",
    unit: "karakter",
    hint: "Batas panjang satu Pesan di dalam pesanan.",
  },
  order_message_rate_per_minute: {
    group: "pesan",
    label: "Pesan per menit",
    unit: "pesan",
    hint: "Batas Pesan yang bisa dikirim satu orang dalam satu menit.",
  },
  listing_faq_max_items: {
    group: "pesan",
    label: "FAQ per jasa",
    unit: "butir",
    hint: "Batas FAQ aktif di satu jasa. Tidak bisa di bawah jumlah FAQ terbanyak yang sudah ada.",
  },
  guest_chat_message_limit: {
    group: "asisten",
    label: "Pertanyaan tamu per percakapan",
    unit: "pesan",
    hint: "Batas pertanyaan tamu yang belum masuk dalam satu percakapan.",
  },
  guest_chat_ip_hourly_limit: {
    group: "asisten",
    label: "Pertanyaan per alamat IP per jam",
    unit: "pesan",
    hint: "Batas pertanyaan dari satu alamat IP dalam satu jam.",
  },
  guest_chat_daily_global_limit: {
    group: "asisten",
    label: "Batas harian seluruh tamu",
    unit: "pesan",
    hint: "Rem darurat untuk seluruh tamu per hari kalender WITA, menyesuaikan kuota harian layanan Asisten.",
  },
  guest_chat_session_hours: {
    group: "asisten",
    label: "Masa berlaku percakapan tamu",
    unit: "jam",
    hint: "Percakapan tamu berakhir setelah ini.",
  },
  kyc_document_max_size_mb: {
    group: "berkas",
    label: "Ukuran dokumen verifikasi usaha",
    unit: "MB",
    hint: "Batas ukuran satu berkas Verifikasi identitas usaha.",
  },
  dispute_evidence_max_size_mb: {
    group: "berkas",
    label: "Ukuran bukti komplain",
    unit: "MB",
    hint: "Batas ukuran satu berkas bukti komplain.",
  },
  orphan_upload_cleanup_hours: {
    group: "berkas",
    label: "Umur foto jasa tak tercatat",
    unit: "jam",
    hint: "Foto jasa yang sudah diunggah tapi tidak pernah dicatat dihapus setelah ini.",
  },
  email_retry_max_attempts: {
    group: "berkas",
    label: "Kirim ulang email gagal",
    unit: "kali",
    hint: "Percobaan ulang di luar pengiriman pertama. 0 mematikan kirim ulang.",
  },
}
