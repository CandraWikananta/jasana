import { apiFetch } from "@/lib/api-client"
import type { ProviderWorker, WorkerApplicationInput } from "@/types/api/provider"

// Kelola pekerja dari sisi pemilik (PRD Frontend 5.10) dan lamaran dari sisi calon pekerja (D53).
// `:id` di seluruh endpoint pemilik adalah provider_workers.id, bukan id akun.

const workerPath = (id: string) => `/providers/me/workers/${encodeURIComponent(id)}`

/** GET /providers/me/workers tanpa filter: pemilik dulu, lalu urut waktu melamar. Tanpa paginasi. */
export async function listAllWorkers(): Promise<ProviderWorker[]> {
  return (await apiFetch<ProviderWorker[]>("/providers/me/workers")).data
}

/** Pelamar saja (`?membership_status=PENDING`). Endpoint yang sama tanpa paginasi, jadi panjang array = jumlahnya. */
export async function listPendingWorkers(): Promise<ProviderWorker[]> {
  return (await apiFetch<ProviderWorker[]>("/providers/me/workers?membership_status=PENDING")).data
}

/** POST .../approve. `listing_ids` pemetaan final (D52); boleh kosong. */
export async function approveWorker(id: string, listingIds: string[]): Promise<ProviderWorker> {
  return (await apiFetch<ProviderWorker>(`${workerPath(id)}/approve`, { method: "POST", body: JSON.stringify({ listing_ids: listingIds }) })).data
}

/** POST .../reject. Alasan hanya dikirim lewat email ke pelamar, tidak disimpan di baris. */
export async function rejectWorker(id: string, reason: string): Promise<ProviderWorker> {
  const body = reason.trim() ? { reason: reason.trim() } : {}
  return (await apiFetch<ProviderWorker>(`${workerPath(id)}/reject`, { method: "POST", body: JSON.stringify(body) })).data
}

/** DELETE: keanggotaan jadi RESIGNED. Barisnya tetap ada. */
export async function removeWorker(id: string): Promise<ProviderWorker> {
  return (await apiFetch<ProviderWorker>(workerPath(id), { method: "DELETE" })).data
}

/** PATCH .../assignments-setting. Mematikannya juga mematikan "Siap terima pesanan" pekerja itu. */
export async function setWorkerAssignments(id: string, acceptsAssignments: boolean): Promise<ProviderWorker> {
  return (
    await apiFetch<ProviderWorker>(`${workerPath(id)}/assignments-setting`, {
      method: "PATCH",
      body: JSON.stringify({ accepts_assignments: acceptsAssignments }),
    })
  ).data
}

/** PUT .../listings: mengganti seluruh pemetaan jasa pekerja ini (sisi pekerja, padanan D93 dari sisi jasa). */
export async function putWorkerListings(id: string, listingIds: string[]): Promise<ProviderWorker> {
  return (await apiFetch<ProviderWorker>(`${workerPath(id)}/listings`, { method: "PUT", body: JSON.stringify({ listing_ids: listingIds }) })).data
}

/** POST /providers/:id/worker-applications (email wajib terverifikasi). */
export async function applyAsWorker(providerId: string, input: WorkerApplicationInput): Promise<ProviderWorker> {
  return (
    await apiFetch<ProviderWorker>(`/providers/${encodeURIComponent(providerId)}/worker-applications`, {
      method: "POST",
      body: JSON.stringify(input),
    })
  ).data
}
