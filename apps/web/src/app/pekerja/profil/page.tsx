import type { Metadata } from "next"
import { WorkerProfile } from "@/features/workers/components/worker-profile"

export const metadata: Metadata = { title: "Profil pekerja" }

export default function PekerjaProfilPage() {
  return <WorkerProfile />
}
