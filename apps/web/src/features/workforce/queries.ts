"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { qk } from "@/lib/query-keys"
import type { ProviderWorker } from "@/types/api/provider"
import { getCapabilities } from "@/features/auth/capabilities"
import { useMe } from "@/features/auth/queries"
import { approveWorker, listAllWorkers, listPendingWorkers, putWorkerListings, rejectWorker, removeWorker, setWorkerAssignments } from "./api"

/** Seluruh pekerja dan pelamar usaha sendiri. Selalu diambil ulang saat dibuka: lamaran bisa masuk kapan saja. */
export function useAllWorkers(enabled = true) {
  return useQuery({ queryKey: qk.providerWorkersAll, queryFn: listAllWorkers, enabled, staleTime: 0 })
}

/**
 * Jumlah pelamar untuk lencana menu Pekerja di sidebar usaha (usulan D396, H229). Hanya usaha BUSINESS yang
 * terverifikasi bisa menerima lamaran (D53), jadi akun lain tidak meminta apa pun. Segar paling lama 60 detik,
 * lebih cepat lewat notifikasi WORKER_APPLICATION (socket-events) dan setelah terima atau tolak (awalan sama).
 */
export function usePendingApplicantCount(): number {
  const { data: me } = useMe()
  const caps = getCapabilities(me)
  const enabled = caps.isVerifiedProvider && caps.providerType === "BUSINESS"
  const { data } = useQuery({
    queryKey: qk.providerWorkersPending,
    queryFn: listPendingWorkers,
    enabled,
    staleTime: 60_000,
    select: (rows) => rows.length,
  })
  return enabled ? (data ?? 0) : 0
}

/**
 * Aksi pemilik atas satu baris pekerja. Tanpa optimistic update: Switch dan tombol menunggu jawaban server.
 * Setelah selesai (berhasil atau gagal), seluruh daftar pekerja diambil ulang, termasuk daftar ACTIVE yang
 * dipakai editor jasa dan dialog penugasan (awalan `providerWorkers`), lalu jasa milik usaha karena
 * pemetaannya ikut berubah (D93). `mutationKey` menandai perubahan milik tab ini (D284).
 */
function useWorkerMutation<V>(fn: (vars: V) => Promise<ProviderWorker>) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: [...qk.providerWorkers, "action"],
    mutationFn: fn,
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: qk.providerWorkers }),
        client.invalidateQueries({ queryKey: qk.listings.mine }),
      ]),
  })
}

export const useApproveWorker = () => useWorkerMutation(({ id, listingIds }: { id: string; listingIds: string[] }) => approveWorker(id, listingIds))
export const useRejectWorker = () => useWorkerMutation(({ id, reason }: { id: string; reason: string }) => rejectWorker(id, reason))
export const useRemoveWorker = () => useWorkerMutation((id: string) => removeWorker(id))
export const useSetWorkerAssignments = () =>
  useWorkerMutation(({ id, accepts }: { id: string; accepts: boolean }) => setWorkerAssignments(id, accepts))
export const usePutWorkerListings = () =>
  useWorkerMutation(({ id, listingIds }: { id: string; listingIds: string[] }) => putWorkerListings(id, listingIds))
