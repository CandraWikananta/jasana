import type { SessionStatus } from "@/lib/session"

export type HeaderAccountView = "skeleton" | "login" | "retry" | "account"

/**
 * Isi kanan header dari status sesi (usulan D389, H138). Tamu yang masih memegang cookie penanda sedang
 * tertunda (D240): refresh gagal karena API tidak terjangkau, bukan ditolak. Header menawarkan Coba lagi,
 * bukan Masuk, karena akunnya belum tentu keluar.
 */
export function headerAccountView(status: SessionStatus, suspended: boolean): HeaderAccountView {
  if (status === "unknown") return "skeleton"
  if (status === "guest") return suspended ? "retry" : "login"
  return "account"
}
