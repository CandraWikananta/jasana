import type { Metadata } from "next"
import { Suspense } from "react"
import { WorkerTasksPage } from "@/features/workers/components/worker-tasks-page"

export const metadata: Metadata = { title: "Tugas" }

export default function PekerjaTugasPage() {
  // Suspense: tab disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={null}>
      <WorkerTasksPage />
    </Suspense>
  )
}
