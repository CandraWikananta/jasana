import type { ProviderWorker } from "./provider"

/**
 * GET /workers/me (apps/api workers.service.ts MyMembershipDto = toWorkerDto + provider). Hanya field
 * yang dipakai web. Koordinat berupa number dari Decimal di mapper.
 */
export interface MyMembership extends ProviderWorker {
  provider_profile_id: string
  current_latitude: number | null
  current_longitude: number | null
  location_updated_at: string | null
  approved_at: string | null
  created_at: string
  provider: { id: string; business_name: string | null; provider_type: "INDIVIDUAL" | "BUSINESS" }
}
