import { apiFetch } from "@/lib/api-client"
import type { PublicSettings } from "@/types/api/wallet"

/** GET /settings (usulan D332): parameter platform_settings yang boleh dibaca frontend (aturan web 6). */
export async function getPublicSettings(): Promise<PublicSettings> {
  return (await apiFetch<PublicSettings>("/settings")).data
}
