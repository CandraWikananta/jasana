"use client"

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { qk } from "@/lib/query-keys"
import { useSessionStatus } from "@/lib/use-session-status"
import { getUnreadNotificationCount, listNotifications, markAllNotificationsRead, markNotificationRead, type NotificationFilter } from "./api"

/** Lencana Bell di header. Ikut terinvalidasi oleh awalan ["notifications"] dari socket. */
export function useUnreadNotificationCount() {
  const status = useSessionStatus()
  return useQuery({ queryKey: qk.notificationsUnread, queryFn: getUnreadNotificationCount, enabled: status === "authenticated" })
}

/** Daftar /notifikasi. Event `notification:new` menginvalidasi awalan yang sama, jadi daftar ikut segar. */
export function useNotifications(filter: NotificationFilter, page: number) {
  return useQuery({
    queryKey: qk.notificationsList(filter, page),
    queryFn: () => listNotifications(filter, page),
    placeholderData: keepPreviousData,
  })
}

/** Tanpa optimistic update: daftar dan lencana diambil ulang setelah server menjawab (pola mutasi lain). */
function useNotificationMutation<A, R>(fn: (arg: A) => Promise<R>) {
  const client = useQueryClient()
  return useMutation({ mutationFn: fn, onSettled: () => client.invalidateQueries({ queryKey: qk.notifications }) })
}

export const useMarkNotificationRead = () => useNotificationMutation((id: string) => markNotificationRead(id))
export const useMarkAllNotificationsRead = () => useNotificationMutation(() => markAllNotificationsRead())
