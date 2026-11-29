import type { OrderDetail, OrderOfferRecipient } from "@/types/api/order"
import type { ProviderWorker } from "@/types/api/provider"

// Kandidat pekerja untuk dialog Terima, Ganti penanggung jawab, dan Atur pendamping (Matriks 2.1 dan 4).
// Backend tidak punya endpoint kandidat per order (PRD 12.1 no. 7), jadi disaring dari GET
// /providers/me/workers. Bentrok jadwal dan in-flight TIDAK disaring di sini: server yang menolak
// dengan 409, dan dialog meminta pekerja lain (Matriks 6).

export interface Candidate {
  id: string
  name: string
  isOwner: boolean
  /** Hanya untuk tawaran Sekarang: jarak penerima ke lokasi, dari server (D102). */
  distanceMeters?: number
}

const active = (w: ProviderWorker) => w.membership_status === "ACTIVE"

/**
 * Penanggung jawab (D50, D44): ACTIVE, menerima penugasan, terpetakan ke jasa order ini, dan bukan
 * penanggung jawab maupun pendamping order ini sekarang. Pemilik di urutan pertama.
 */
export function assigneeCandidates(workers: ProviderWorker[], order: OrderDetail): Candidate[] {
  const taken = new Set([order.assigned_worker?.id, ...order.crew.map((c) => c.id)])
  return workers
    .filter((w) => active(w) && w.accepts_assignments && w.listings.some((l) => l.id === order.listing.id) && !taken.has(w.id))
    .sort((a, b) => Number(b.is_owner) - Number(a.is_owner) || a.display_name.localeCompare(b.display_name, "id"))
    .map((w) => ({ id: w.id, name: w.display_name, isOwner: w.is_owner }))
}

/** Pendamping (D69): pekerja ACTIVE mana pun selain penanggung jawab, tanpa syarat pemetaan. */
export function crewCandidates(workers: ProviderWorker[], assigneeId: string | null): Candidate[] {
  return workers
    .filter((w) => active(w) && w.id !== assigneeId)
    .sort((a, b) => Number(b.is_owner) - Number(a.is_owner) || a.display_name.localeCompare(b.display_name, "id"))
    .map((w) => ({ id: w.id, name: w.display_name, isOwner: w.is_owner }))
}

/** Sekarang (D70, D102): hanya penerima tawaran yang belum menolak dan belum lewat SLA, terdekat dulu. */
export function offerCandidates(offers: OrderOfferRecipient[]): Candidate[] {
  return offers
    .filter((o) => o.status === "OFFERED")
    .sort((a, b) => a.distance_meters - b.distance_meters)
    .map((o) => ({ id: o.worker_id, name: o.name, isOwner: false, distanceMeters: o.distance_meters }))
}

/**
 * Matriks 6: penolakan karena pekerja yang dipilih (bentrok, in-flight, belum terpetakan, tidak bisa
 * ditugaskan) membiarkan dialog terbuka supaya pemilik memilih yang lain. Selebihnya (409 lain, 403)
 * berarti order sudah berubah: dialog ditutup lalu data diambil ulang.
 */
const PICK_ANOTHER = new Set(["WORKER_HAS_INFLIGHT_ORDER", "WORKER_SCHEDULE_CONFLICT", "WORKER_NOT_MAPPED_TO_LISTING", "WORKER_NOT_ASSIGNABLE"])

export function assignFailure(status: number | null, code: string | null): "pick_another" | "stale" | "message" {
  if (code !== null && PICK_ANOTHER.has(code)) return "pick_another"
  if (status === 409 || status === 403) return "stale"
  return "message"
}

/** Usulan D308: pemilik yang juga pekerja ikut ditawari kalau namanya ada di daftar penerima yang masih terbuka. */
export function isOfferedTo(offers: OrderOfferRecipient[] | undefined, workerId: string | undefined): boolean {
  return workerId !== undefined && (offers ?? []).some((o) => o.worker_id === workerId && o.status === "OFFERED")
}
