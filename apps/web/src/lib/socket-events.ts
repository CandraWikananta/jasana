import type { OrderActorType, OrderStatus } from "@jasana/shared"
import type { QueryClient, QueryKey } from "@tanstack/react-query"
import type { NotificationDto } from "@/types/api/notification"
import type { OrderMessageDto } from "@/types/api/order"
import { qk } from "./query-keys"

// Event Socket.IO dari apps/api (realtime/socket.ts dan pemanggil emit di modul orders dan
// notifications). Socket hanya pemicu (D217, aturan web 13): event memicu invalidasi cache,
// data tetap diambil ulang lewat REST.

export interface OrderStatusChangedPayload {
  order_id: string
  from_status: OrderStatus | null
  to_status: OrderStatus
  /** H170: aktor baris riwayat transisi ini. */
  actor: OrderActorType
  timestamp: string
}

export interface OrderAssignmentChangedPayload {
  order_id: string
  from_worker_name: string | null
  to_worker_name: string
}

interface OfferSummary {
  order_id: string
  order_number: string
  listing_title: string
  service_address: string
  total_amount: number
  response_deadline_at: string
}

/** Ke room user pekerja membawa `distance_meters`, ke room provider membawa `recipient_count`. */
export type OrderOfferPayload = OfferSummary & ({ distance_meters: number } | { recipient_count: number })

export interface OrderOfferClosedPayload {
  order_id: string
  reason: "CLAIMED" | "EXPIRED"
}

/** H186 (usulan D314): order Terjadwal baru, ke room provider saja. Ringkasan tanpa nominal. */
export interface OrderCreatedPayload {
  order_id: string
  order_number: string
  listing_title: string
  booking_mode: "SCHEDULED"
  scheduled_at: string
  response_deadline_at: string
}

/** Hanya relay, tidak ditulis ke basis data (D112). */
export interface OrderLocationUpdatePayload {
  order_id: string
  latitude: number
  longitude: number
  timestamp: string
}

/** Sama dengan butir GET /notifications (PRD Backend, event `notification:new`). */
export type NotificationPayload = NotificationDto

export interface ServerEvents {
  "order:status_changed": OrderStatusChangedPayload
  "order:assignment_changed": OrderAssignmentChangedPayload
  "order:offer": OrderOfferPayload
  "order:offer_closed": OrderOfferClosedPayload
  "order:created": OrderCreatedPayload
  "order:location_update": OrderLocationUpdatePayload
  "order:message": OrderMessageDto
  "notification:new": NotificationPayload
}

const orderId = (payload: unknown): string | null => {
  const id = (payload as { order_id?: unknown } | null)?.order_id
  return typeof id === "string" ? id : null
}

/** Kunci query yang basi karena satu event (PRD Frontend 7.3). Event tak dikenal: tidak ada. */
export function invalidationsFor(event: string, payload: unknown): QueryKey[] {
  const id = orderId(payload)
  switch (event) {
    case "order:status_changed": {
      const keys: QueryKey[] = [qk.orders.lists, qk.worker.orders]
      if (id) keys.push(qk.orders.detail(id), qk.orders.history(id))
      const to = (payload as Partial<OrderStatusChangedPayload>).to_status
      if (to === "SETTLED" || to === "REFUNDED") keys.push(qk.wallet)
      return keys
    }
    case "order:assignment_changed":
      return id ? [qk.orders.detail(id), qk.worker.orders] : [qk.worker.orders]
    case "order:message":
      return id ? [qk.orders.messages(id)] : []
    case "order:offer":
      return [qk.worker.orders, qk.orders.lists]
    case "order:offer_closed":
      // Daftar penerima di dialog Terima pemilik ikut basi (D301).
      return id ? [qk.worker.orders, qk.orders.lists, qk.orders.offers(id)] : [qk.worker.orders, qk.orders.lists]
    case "order:created":
      return [qk.orders.lists]
    case "notification:new":
      // Usulan D317: pekerja tidak punya room sendiri dan status order hanya dikirim ke room order. Penugasan
      // baru, penambahan sebagai pendamping, dan toggle yang dimatikan karena tidak merespons tawaran (D116)
      // hanya terlihat lewat notifikasi, jadi daftar tugas dan keanggotaan ikut diambil ulang.
      // Keputusan admin atas pencairan (W7) hanya sampai lewat notifikasi WITHDRAWAL; saldo bisa kembali (D134).
      // Lamaran baru hanya sampai ke pemilik lewat notifikasi WORKER_APPLICATION: lencana Pekerja ikut segar (D396).
      switch ((payload as Partial<NotificationPayload> | null)?.type) {
        case "WITHDRAWAL":
          return [qk.notifications, qk.worker.orders, qk.worker.me, qk.wallet]
        case "WORKER_APPLICATION":
          return [qk.notifications, qk.worker.orders, qk.worker.me, qk.providerWorkersPending]
        default:
          return [qk.notifications, qk.worker.orders, qk.worker.me]
      }
    // order:location_update menggerakkan penanda peta lewat onSocketEvent, tanpa invalidasi.
    default:
      return []
  }
}

/**
 * Event selama koneksi putus hilang, jadi setelah tersambung ULANG seluruh data yang biasanya
 * diperbarui socket dianggap basi. Awalan ["orders"] mencakup daftar, detail, dan pesan. Toggle pekerja
 * ikut, karena presence-sweep bisa mematikannya selama koneksi putus tanpa event apa pun (usulan D317).
 */
export const RECONNECT_INVALIDATIONS: QueryKey[] = [qk.orders.all, qk.worker.orders, qk.notifications, qk.worker.me]

export function createRealtimeHandlers(client: QueryClient) {
  const invalidate = (keys: QueryKey[]) => {
    for (const queryKey of keys) void client.invalidateQueries({ queryKey })
  }
  return {
    onEvent: (event: string, payload: unknown) => invalidate(invalidationsFor(event, payload)),
    onReconnect: () => invalidate(RECONNECT_INVALIDATIONS),
  }
}
