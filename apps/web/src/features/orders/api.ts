import type { OrderStatus } from "@jasana/shared"
import { apiFetch } from "@/lib/api-client"
import type { OrderDetail, OrderHistoryEntry } from "@/types/api/order"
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

/** POST /orders/:id/cancel (T4, T7, T9, T11). Alasan opsional dan tidak dikumpulkan di W3b. */
export async function cancelOrder(id: string): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>(path(id, "/cancel"), { method: "POST", body: JSON.stringify({}) })).data
}
