import type { Metadata } from "next"
import { ProviderProfilePage } from "@/features/providers/components/provider-profile-page"

export const metadata: Metadata = { title: "Profil usaha" }

export default function ProfilUsahaPage() {
  return <ProviderProfilePage />
}
