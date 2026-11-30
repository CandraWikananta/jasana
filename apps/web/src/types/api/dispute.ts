import type { OrderActorType, OrderStatus } from "@jasana/shared"
import type { DisputeStatus } from "./enums"

// Bentuk JSON apps/api/src/modules/disputes/disputes.service.ts (toDto dan getDispute).

export type DisputeCategory = "WORK_NOT_DONE" | "POOR_QUALITY" | "PROVIDER_NO_SHOW" | "CLIENT_NO_SHOW" | "PAYMENT_ISSUE" | "OTHER"
export type EvidenceFileType = "image/jpeg" | "image/png" | "application/pdf"

/** Respons POST /orders/:id/disputes. */
export interface DisputeDto {
  id: string
  order_id: string
  order_number: string
  order_status: OrderStatus
  raised_by_user_id: string
  raised_by_role: "CLIENT" | "PROVIDER"
  category: DisputeCategory
  description: string
  status: DisputeStatus
  resolution_note: string | null
  refund_amount: number | null
  resolved_by: string | null
  created_at: string
  resolved_at: string | null
}

/** Respons POST /disputes/:id/evidences. `file_url` tidak pernah ikut (bucket private). */
export interface EvidenceDto {
  id: string
  uploaded_by_user_id: string
  file_type: EvidenceFileType
  description: string | null
  created_at: string
}

/** GET /disputes/:id. `signed_url` null kalau server gagal menandatangani; berumur `signed_url_expires_in` detik. */
export interface DisputeDetail extends DisputeDto {
  evidences: (EvidenceDto & { signed_url: string | null; signed_url_expires_in: number })[]
  /** Nominal order untuk ringkasan dampak putusan admin (D133). */
  order: { order_number: string; status: OrderStatus; total_amount: number; platform_fee: number; provider_earning: number; platform_fee_refunded: number }
  /** Seluruh pesan dalam order sebagai bukti, terlama dulu (D79). */
  order_messages: { id: string; sender_user_id: string; sender_role: OrderActorType; content: string; created_at: string }[]
}
