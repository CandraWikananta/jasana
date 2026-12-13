"use client"

import { useRouter } from "next/navigation"
import { ErrorState } from "@/components/shared/error-state"

/**
 * Galat bagian jasa per kategori. Hero dan fakta tetap tampil, hanya bagian ini yang gagal. Galat tidak
 * disimpan cache beranda (D413), jadi router.refresh() benar-benar mengambil ulang dari API.
 */
export function SectionsError({ message }: { message: string }) {
  const router = useRouter()
  return <ErrorState title="Jasa gagal dimuat" message={message} onRetry={() => router.refresh()} />
}
