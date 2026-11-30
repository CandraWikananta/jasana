import { apiFetch } from "@/lib/api-client"
import type { Point } from "@/lib/geo"
import type { MyMembership } from "@/types/api/worker"

/** GET /workers/me. 403 FORBIDDEN_ACTOR kalau keanggotaan tidak lagi ACTIVE. */
export async function getMyMembership(): Promise<MyMembership> {
  return (await apiFetch<MyMembership>("/workers/me")).data
}

/**
 * PATCH /workers/me/availability. Menyalakan WAJIB membawa koordinat (PRD Frontend 5.7, workers.schema.ts),
 * mematikan tidak mengirim apa pun selain flag.
 */
export async function setAvailability(body: { is_available: true; at: Point } | { is_available: false }): Promise<MyMembership> {
  const payload = body.is_available ? { is_available: true, latitude: body.at.lat, longitude: body.at.lng } : { is_available: false }
  return (await apiFetch<MyMembership>("/workers/me/availability", { method: "PATCH", body: JSON.stringify(payload) })).data
}

/** PATCH /workers/me/location (D66): dikirim berdasarkan perpindahan, lihat location-policy.ts. */
export async function updateLocation(at: Point): Promise<MyMembership> {
  return (await apiFetch<MyMembership>("/workers/me/location", { method: "PATCH", body: JSON.stringify({ latitude: at.lat, longitude: at.lng }) })).data
}
