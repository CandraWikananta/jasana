import { ApiError } from "@/lib/api-error"
import type { SessionStatus } from "@/lib/session"
import type { Me } from "@/types/api/auth"
import type { ProviderWorker } from "@/types/api/provider"

/** Tab Kelola pekerja (PRD Frontend 5.10), disimpan di `?tab=`. */
export type WorkersTab = "pelamar" | "aktif"

export function parseWorkersTab(value: string | null): WorkersTab {
  return value === "aktif" ? "aktif" : "pelamar"
}

/**
 * Pelamar (PENDING, yang paling lama menunggu dulu) dan pekerja aktif (pemilik dulu, lalu urutan server).
 * REJECTED dan RESIGNED tidak ditampilkan: PRD hanya mengenal dua tab.
 */
export function splitWorkers(workers: readonly ProviderWorker[]) {
  const applicants = workers
    .filter((w) => w.membership_status === "PENDING")
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  const active = workers
    .filter((w) => w.membership_status === "ACTIVE")
    .sort((a, b) => Number(b.is_owner) - Number(a.is_owner))
  return { applicants, active }
}

/** Pekerja yang bisa ditugaskan selain `exceptId`. Dipakai untuk petunjuk, server tetap penentunya (H27). */
export function otherAssignableCount(active: readonly ProviderWorker[], exceptId: string): number {
  return active.filter((w) => w.id !== exceptId && w.accepts_assignments).length
}

// token-check-ignore: regex UUID, bukan kelas Tailwind
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

/**
 * Judul jasa dari `details` LISTING_HAS_NO_WORKER (`<id> (<judul>)`, workforce.ts). Judul dari daftar jasa
 * milik sendiri dipakai kalau ada, supaya tidak bergantung pada format pesan server.
 */
export function strandedListingTitles(error: unknown, known: readonly { id: string; title: string }[]): string[] {
  if (!(error instanceof ApiError) || error.code !== "LISTING_HAS_NO_WORKER") return []
  return error.details
    .filter((d) => d.path === "listing_id")
    .map((d) => {
      const id = UUID.exec(d.message)?.[0]
      const found = id ? known.find((l) => l.id === id) : undefined
      if (found) return found.title
      const title = /\((.*)\)$/.exec(d.message)?.[1]
      return title ?? d.message
    })
}

export type ApplyEligibility =
  /** Sesi belum diketahui: render sama dengan server (tautan biasa). */
  | "unknown"
  | "guest"
  /** Pemilik usaha ini, atau sudah pekerja aktif di sini. */
  | "member-here"
  /** Masih pekerja aktif atau pemilik di usaha lain (D36, D39). */
  | "member-elsewhere"
  | "eligible"

/** Tombol lamar hanya untuk orang luar tanpa keanggotaan aktif (D33, D53). */
export function getApplyEligibility(status: SessionStatus, me: Me | undefined, providerId: string): ApplyEligibility {
  if (status === "guest") return "guest"
  if (status !== "authenticated" || !me) return "unknown"
  if (me.provider?.id === providerId || me.worker?.provider_profile_id === providerId) return "member-here"
  if (me.worker) return "member-elsewhere"
  return "eligible"
}
