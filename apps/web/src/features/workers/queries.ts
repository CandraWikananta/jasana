"use client"

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { acceptOrder, declineOffer, listOrders } from "@/features/orders/api"
import { nextPage } from "@/features/orders/order-list"
import type { Point } from "@/lib/geo"
import { qk } from "@/lib/query-keys"
import type { MyMembership } from "@/types/api/worker"
import { getMyMembership, setAvailability } from "./api"
import { DONE_TASK_STATUSES, OPEN_TASK_LIMIT, OPEN_TASK_STATUSES } from "./worker-tasks"

const PAGE_SIZE = 20

export function useMyMembership(enabled = true) {
  return useQuery({ queryKey: qk.worker.me, queryFn: getMyMembership, enabled })
}

/** Toggle ketersediaan. Cache diisi dari respons server, tanpa optimistic update. */
export function useSetAvailability() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { is_available: true; at: Point } | { is_available: false }) => setAvailability(body),
    onSuccess: (membership: MyMembership) => client.setQueryData(qk.worker.me, membership),
  })
}

/**
 * Tawaran Sekarang untuk pekerja ini (D102, usulan D307): baris PENDING_ACCEPTANCE dari GET /orders?as=worker
 * hanya yang ditawarkan kepadanya dan belum dilewati. `order:offer` dan `order:offer_closed` menginvalidasi
 * awalan qk.worker.orders (socket-events.ts), jadi kartu selalu dari server.
 */
export function useWorkerOffers(options: { enabled?: boolean; refetchInterval?: number | false } = {}) {
  return useQuery({
    queryKey: qk.worker.ordersList({ kind: "tawaran" }),
    queryFn: async () => (await listOrders({ as: "worker", status: ["PENDING_ACCEPTANCE"], page: 1, limit: OPEN_TASK_LIMIT })).data,
    select: (orders) => orders.filter((o) => o.booking_mode === "AVAILABLE_NOW"),
    enabled: options.enabled ?? true,
    refetchInterval: options.refetchInterval,
  })
}

/** Tugas yang belum selesai, satu halaman untuk tab Aktif, Terjadwal, dan Pendamping (usulan D319). */
export function useOpenTasks(options: { refetchInterval?: number | false } = {}) {
  return useQuery({
    queryKey: qk.worker.ordersList({ kind: "terbuka" }),
    queryFn: () => listOrders({ as: "worker", status: OPEN_TASK_STATUSES, page: 1, limit: OPEN_TASK_LIMIT }),
    refetchInterval: options.refetchInterval,
  })
}

/** Tab Selesai, berhalaman di server ("Muat lebih banyak" per 20, PRD Frontend 7.4). */
export function useDoneTasks() {
  return useInfiniteQuery({
    queryKey: qk.worker.ordersList({ kind: "selesai" }),
    queryFn: ({ pageParam }) => listOrders({ as: "worker", status: DONE_TASK_STATUSES, page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last, pages, lastPage) => nextPage(pages.reduce((n, p) => n + p.data.length, 0), lastPage, last.meta?.total),
  })
}

/** Klaim tawaran: POST /accept body kosong (Matriks 2.1). `mutationKey` menandai aksi tab ini (D284). */
export function useClaimOffer(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: qk.orders.action(id),
    mutationFn: () => acceptOrder(id, {}),
    onSuccess: (order) => {
      client.setQueryData(qk.orders.detail(id), order)
      void client.invalidateQueries({ queryKey: qk.worker.orders })
      void client.invalidateQueries({ queryKey: qk.orders.history(id) })
    },
  })
}

export function useSkipOffer(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: qk.orders.action(id),
    mutationFn: () => declineOffer(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: qk.worker.orders })
      // Setelah melewati, detailnya tidak lagi boleh dibaca (403); cache lama dibuang.
      client.removeQueries({ queryKey: qk.orders.detail(id) })
    },
  })
}
