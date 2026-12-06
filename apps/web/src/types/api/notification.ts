import type { NotificationRecipientRole, NotificationType } from "./enums"

// Bentuk JSON modul notifications (apps/api/src/modules/notifications/notifications.mapper.ts). Satu bentuk
// untuk GET /notifications dan payload socket `notification:new`.

export interface NotificationDto {
  /** BigInt di basis data, dikirim sebagai string. */
  id: string
  type: NotificationType
  title: string
  body: string | null
  reference_type: string | null
  reference_id: string | null
  /** Usulan D369. Null untuk baris sebelum W9a (tanpa backfill). */
  recipient_role: NotificationRecipientRole | null
  is_read: boolean
  read_at: string | null
  created_at: string
}
