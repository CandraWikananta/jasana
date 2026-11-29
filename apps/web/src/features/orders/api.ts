import type { OrderStatus } from "@jasana/shared"
import { apiFetch } from "@/lib/api-client"
import type { OrderDetail, OrderHistoryEntry, OrderMessageDto, OrderPayment, VerificationCodeDto } from "@/types/api/order"
import type { CreateOrderBody } from "./order-form"

const path = (id: string, rest = "") => `/orders/${encodeURIComponent(id)}${rest}`

/** POST /orders. Body hanya pilihan; seluruh nominal dihitung ulang server (aturan web 2). */
export async function createOrder(body: CreateOrderBody): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>("/orders", { method: "POST", body: JSON.stringify(body) })).data
}

export async function getOrder(id: string): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>(path(id))).data
}

/** GET /orders sebagai client, `status` berupa daftar (usulan D280). */
export function listOrders(params: { status: OrderStatus[]; page: number; limit: number }) {
  return apiFetch<OrderDetail[]>("/orders", { query: { status: params.status.join(","), page: params.page, limit: params.limit } })
}

export async function getOrderHistory(id: string): Promise<OrderHistoryEntry[]> {
  return (await apiFetch<OrderHistoryEntry[]>(path(id, "/history"))).data
}

/**
 * POST /orders/:id/payment (usulan D286): invoice yang masih berlaku dikembalikan apa adanya, yang
 * tidak ada atau kedaluwarsa dibuatkan baru oleh server. Dipakai setiap kali tombol Bayar ditekan.
 */
export async function renewPayment(id: string): Promise<OrderPayment> {
  return (await apiFetch<OrderPayment>(path(id, "/payment"), { method: "POST", body: JSON.stringify({}) })).data
}

/** GET /orders/:id/verification-code, hanya client saat AWAITING_VERIFICATION (D60). */
export async function getVerificationCode(id: string): Promise<VerificationCodeDto> {
  return (await apiFetch<VerificationCodeDto>(path(id, "/verification-code"))).data
}

/** POST /orders/:id/verification-code (D111): kode yang masih berlaku dikembalikan tanpa rotasi. */
export async function renewVerificationCode(id: string): Promise<VerificationCodeDto> {
  return (await apiFetch<VerificationCodeDto>(path(id, "/verification-code"), { method: "POST", body: JSON.stringify({}) })).data
}

/** GET /orders/:id/messages, terbaru dulu, berbasis halaman. */
export function listMessages(id: string, page: number, limit: number) {
  return apiFetch<OrderMessageDto[]>(path(id, "/messages"), { query: { page, limit } })
}

export async function sendMessage(id: string, content: string): Promise<OrderMessageDto> {
  return (await apiFetch<OrderMessageDto>(path(id, "/messages"), { method: "POST", body: JSON.stringify({ content }) })).data
}

/** PATCH /orders/:id/messages/read: menandai pesan sisi lawan dan notifikasi pesan pemanggil. */
export async function markMessagesRead(id: string): Promise<void> {
  await apiFetch<{ updated: number }>(path(id, "/messages/read"), { method: "PATCH" })
}

/** POST /orders/:id/cancel (T4, T7, T9, T11). Alasan opsional dan tidak dikumpulkan di W3b. */
export async function cancelOrder(id: string): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>(path(id, "/cancel"), { method: "POST", body: JSON.stringify({}) })).data
}
