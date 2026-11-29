// Bentuk JSON GET /providers/:id (providers.service.ts getPublicProvider).
// Tanpa alamat dan koordinat basis usaha (D78).

export type ProviderType = "INDIVIDUAL" | "BUSINESS"

export interface PublicProvider {
  id: string
  /** business_name, atau nama pemilik untuk INDIVIDUAL tanpa nama usaha. */
  display_name: string
  business_name: string | null
  bio: string | null
  provider_type: ProviderType
  service_radius_km: number | null
  rating_average: number
  rating_count: number
  completed_orders_count: number
  verified_at: string | null
  accepts_worker_applications: boolean
  listings: { id: string; title: string }[]
}

/** Butir GET /providers/me/workers (workers.mapper.ts toWorkerDto), hanya field yang dipakai web. */
export interface ProviderWorker {
  id: string
  display_name: string
  is_owner: boolean
  membership_status: "PENDING" | "ACTIVE" | "REJECTED" | "RESIGNED"
  accepts_assignments: boolean
  is_available: boolean
  /** Jasa tempat pekerja ini dipetakan (D50). */
  listings: { id: string; title: string; status: string }[]
}
