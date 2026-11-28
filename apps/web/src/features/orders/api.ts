import { apiFetch } from "@/lib/api-client"
import type { OrderDetail } from "@/types/api/order"
import type { CreateOrderBody } from "./order-form"

/** POST /orders. Body hanya pilihan; seluruh nominal dihitung ulang server (aturan web 2). */
export async function createOrder(body: CreateOrderBody): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>("/orders", { method: "POST", body: JSON.stringify(body) })).data
}

export async function getOrder(id: string): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>(`/orders/${encodeURIComponent(id)}`)).data
}
