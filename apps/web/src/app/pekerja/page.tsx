import type { Metadata } from "next"
import { WorkerHome } from "@/features/workers/components/worker-home"

export const metadata: Metadata = { title: "Beranda pekerja" }

export default function PekerjaPage() {
  return <WorkerHome />
}
