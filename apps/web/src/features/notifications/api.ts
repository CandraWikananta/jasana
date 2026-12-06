import { apiFetch } from "@/lib/api-client"
import type { NotificationDto } from "@/types/api/notification"

export const NOTIFICATIONS_PAGE_SIZE = 20

/** Saring daftar: semua, atau hanya yang belum dibaca (`?filter=belum`, usulan D373). */
export type NotificationFilter = "semua" | "belum"

/**
 * Jumlah notifikasi in-app belum dibaca. GET /notifications menaruhnya di `meta.unread_count` (H142 ditutup:
 * sekarang bagian dari PaginationMeta di packages/shared), jadi cukup minta satu baris.
 */
export async function getUnreadNotificationCount(): Promise<number> {
  const { meta } = await apiFetch<NotificationDto[]>("/notifications", { query: { limit: 1 } })
  return meta?.unread_count ?? 0
}

export async function listNotifications(filter: NotificationFilter, page: number) {
  const { data, meta } = await apiFetch<NotificationDto[]>("/notifications", {
    query: { page, limit: NOTIFICATIONS_PAGE_SIZE, ...(filter === "belum" ? { is_read: "false" } : {}) },
  })
  return { items: data, total: meta?.total ?? data.length, unread: meta?.unread_count ?? 0 }
}

/** Idempoten di server: yang sudah dibaca dibalas apa adanya. */
export const markNotificationRead = async (id: string) =>
  (await apiFetch<NotificationDto>(`/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" })).data

export const markAllNotificationsRead = async () => (await apiFetch<{ updated: number }>("/notifications/read-all", { method: "PATCH" })).data
