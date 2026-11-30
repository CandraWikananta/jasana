import type { OrderStatus } from "@jasana/shared"
import type { OrderDetail, OrderMessageDto } from "@/types/api/order"
import type { Viewer } from "./order-actions"

// Pesan dalam order (Matriks 3.2, usulan D289). Murni, diberi `now` dari luar, seperti getOrderActions.

/**
 * Batas kotak tulis = `order_message_max_length` dari GET /settings (usulan D332, menutup H177). Sampai termuat
 * dipakai 2000, plafon CHECK basis data (bukan setting), dan server tetap menolak lewat 422.
 */
export const ORDER_MESSAGE_DB_MAX_LENGTH = 2000
/** Penghitung muncul di 80% batas (DS 6.2: mulai 1.600 dari 2.000). */
export const messageCounterFrom = (max: number) => Math.floor(max * 0.8)

/** Cermin `isMessageWindowOpen` di order-messages.service.ts (H70). */
const OPEN: ReadonlySet<OrderStatus> = new Set(["ACCEPTED", "PAID", "ON_THE_WAY", "ARRIVED", "IN_PROGRESS", "AWAITING_VERIFICATION"])

export type MessageComposer = { canSend: true } | { canSend: false; reason: string }

export function getMessageComposer(order: OrderDetail, viewer: Viewer, now: Date): MessageComposer {
  const open =
    OPEN.has(order.status) ||
    (order.status === "COMPLETED" && order.settlement_due_at !== null && now.getTime() < new Date(order.settlement_due_at).getTime())
  if (!open) {
    return order.status === "PENDING_ACCEPTANCE"
      ? { canSend: false, reason: "Pesan bisa dikirim setelah penyedia menerima pesanan." }
      : { canSend: false, reason: "Percakapan sudah ditutup" }
  }
  // H71: pendamping, pekerja lain, dan admin hanya membaca.
  if (!viewer.isClient && !viewer.isOwner && !viewer.isAssignee) return { canSend: false, reason: "Kamu hanya bisa membaca percakapan ini." }
  return { canSend: true }
}

/** Label pengirim Matriks 3.2. */
export function senderLabel(message: OrderMessageDto, order: OrderDetail, meId: string): string {
  if (message.sender_user_id === meId) return "Kamu"
  switch (message.sender_role) {
    case "PROVIDER":
      return order.provider.business_name ?? message.sender_name
    case "WORKER":
      return `${message.sender_name}, penanggung jawab`
    case "CLIENT":
      return "Pelanggan"
    default:
      return message.sender_name
  }
}

/** Id pesan adalah bigint berbentuk string tanpa nol di depan: urut bilangan = urut panjang, lalu teks. */
const byId = (a: OrderMessageDto, b: OrderMessageDto) =>
  a.id.length - b.id.length || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/**
 * Halaman dari server terbaru dulu dan berbasis offset, jadi pesan baru menggeser batas halaman dan
 * bisa membuat satu pesan muncul di dua halaman. Digabung tanpa duplikat, urut naik (terlama di atas).
 */
export function mergeMessages(pages: OrderMessageDto[][]): OrderMessageDto[] {
  const seen = new Map<string, OrderMessageDto>()
  for (const page of pages) for (const message of page) if (!seen.has(message.id)) seen.set(message.id, message)
  return [...seen.values()].sort(byId)
}

/** Pesan sisi lawan yang belum dibaca. Sisi penyedia (PROVIDER, WORKER) melawan CLIENT, seperti server. */
export function unreadFromOtherSide(messages: OrderMessageDto[], viewer: Viewer, meId: string): OrderMessageDto[] {
  const providerSide = !viewer.isClient
  return messages.filter(
    (m) => m.read_at === null && m.sender_user_id !== meId && (providerSide ? m.sender_role === "CLIENT" : m.sender_role !== "CLIENT"),
  )
}
