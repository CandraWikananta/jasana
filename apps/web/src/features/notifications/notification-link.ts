import type { Area, Capabilities } from "@/features/auth/capabilities"
import type { NotificationRecipientRole } from "@/types/api/enums"
import type { NotificationDto } from "@/types/api/notification"

type LinkInput = Pick<NotificationDto, "type" | "reference_type" | "reference_id" | "recipient_role">
type LinkCaps = Pick<Capabilities, "areas" | "isVerifiedProvider" | "isWorker">

const ORDER_PATH: Record<NotificationRecipientRole, (id: string) => string> = {
  CLIENT: (id) => `/pesanan/${id}`,
  PROVIDER: (id) => `/usaha/pesanan/${id}`,
  WORKER: (id) => `/pekerja/tugas/${id}`,
  // Tawaran dan toggle yang dimatikan: diambil dan dinyalakan dari beranda pekerja, bukan dari tugas.
  OFFERED_WORKER: () => "/pekerja",
  // Komplain dibuka: reference_id berisi id order, bukan id komplain, jadi ke antrean (H239).
  ADMIN: () => "/admin/komplain",
}

/** Peran yang punya tab Pesan di detail pesanannya. */
const HAS_MESSAGES = new Set<NotificationRecipientRole>(["CLIENT", "PROVIDER", "WORKER"])

/**
 * Peran untuk baris tanpa `recipient_role` (sebelum W9a, tanpa backfill, H237). Hanya kalau satu-satunya
 * kemungkinan: akun yang hanya punya area pelanggan pasti menerimanya sebagai pelanggan.
 */
function fallbackOrderRole(caps: LinkCaps): NotificationRecipientRole | null {
  return caps.areas.length === 1 && caps.areas[0] === "pelanggan" ? "CLIENT" : null
}

/**
 * Halaman tujuan notifikasi (usulan D371). Tidak pernah membaca judul: judul ditulis ulang di W9b (H180).
 * `null` berarti tanpa tautan; butirnya tetap tampil dan klik hanya menandainya dibaca.
 */
export function notificationHref(n: LinkInput, caps: LinkCaps): string | null {
  const id = n.reference_id
  if (!id) return null
  switch (n.reference_type) {
    case "order": {
      const role = n.recipient_role ?? fallbackOrderRole(caps)
      if (!role) return null
      const path = ORDER_PATH[role](encodeURIComponent(id))
      return n.type === "ORDER_MESSAGE" && HAS_MESSAGES.has(role) ? `${path}?tab=pesan` : path
    }
    case "provider_profile":
      // Disetujui atau perubahan tipe: profil usaha. Ditolak: pendaftaran ulang.
      return caps.isVerifiedProvider ? "/usaha/profil" : "/usaha/daftar"
    case "provider_worker": {
      // Pemilik menerima "Lamaran baru"; pelamar menerima keputusannya.
      const role = n.recipient_role ?? (caps.isVerifiedProvider ? "PROVIDER" : caps.isWorker ? "WORKER" : null)
      if (role === "PROVIDER") return "/usaha/pekerja"
      // Pelamar yang ditolak tidak punya area pekerja.
      return role === "WORKER" && caps.isWorker ? "/pekerja/profil" : null
    }
    case "taxonomy_request":
      return "/usaha/usulan"
    case "withdrawal":
      return "/usaha/saldo?tab=pencairan"
    default:
      // Termasuk "review" pada baris lama: id ulasan tidak bisa dipetakan ke pesanan (usulan D370).
      return null
  }
}

const AREA_OF_ROLE: Record<NotificationRecipientRole, Area> = {
  CLIENT: "pelanggan",
  PROVIDER: "usaha",
  WORKER: "pekerja",
  OFFERED_WORKER: "pekerja",
  ADMIN: "admin",
}

export const AREA_LABEL: Record<Area, string> = { pelanggan: "Pelanggan", usaha: "Usaha", pekerja: "Pekerja", admin: "Admin" }

/**
 * Label area kecil di butir (usulan D372), hanya untuk akun yang punya lebih dari satu area dan baris yang
 * perannya diketahui. Notifikasi non-pesanan tanpa peran tidak diberi label.
 */
export function notificationArea(n: Pick<NotificationDto, "recipient_role">, caps: Pick<Capabilities, "areas">): Area | null {
  if (caps.areas.length < 2 || !n.recipient_role) return null
  return AREA_OF_ROLE[n.recipient_role]
}
