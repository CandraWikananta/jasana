import type { BookingMode, OrderActorType, OrderStatus } from "@jasana/shared"
import type { DisputeStatus, RefundStatus } from "./enums"
import type { ProviderType } from "./provider"

// Bentuk JSON order (apps/api/src/modules/orders/orders.mapper.ts toOrderDto). snake_case,
// uang integer rupiah, waktu ISO 8601 UTC. Kode verifikasi tidak pernah ikut (D60).

export type LocationSource = "SAVED_ADDRESS" | "CURRENT_LOCATION" | "MAP_PIN"
export type PaymentStatus = "PENDING" | "PAID" | "EXPIRED" | "FAILED"

/** Satu baris opsi terpilih yang sudah dihitung server (order-pricing.ts PricedLine). */
export interface PricedLine {
  attribute_key: string
  label: string
  option_value: string | null
  quantity: number
  unit_delta: number
  amount: number
}

export interface OrderPayment {
  status: PaymentStatus
  amount: number
  invoice_url: string | null
  expires_at: string | null
  paid_at: string | null
}

export interface OrderPrice {
  listing_base_amount: number
  options: PricedLine[]
  options_amount: number
  total_amount: number
  platform_fee: number
  provider_earning: number
}

/** GET /orders/:id/offers, khusus pemilik (D301), urut terdekat. */
export interface OrderOfferRecipient {
  worker_id: string
  name: string
  distance_meters: number
  status: "OFFERED" | "DECLINED" | "SLA_MISSED"
  offered_at: string
  declined_at: string | null
  sla_missed_at: string | null
}

export interface OrderDetail {
  id: string
  order_number: string
  status: OrderStatus
  booking_mode: BookingMode
  scheduled_at: string | null
  /** H131: `scheduled_at` dikurangi jeda boleh berangkat. Null untuk AVAILABLE_NOW. */
  depart_available_at: string | null
  client_id: string
  /** H187 (usulan D314): nama pelanggan saja, tanpa kontak. */
  client_name: string
  provider: { id: string; business_name: string | null; provider_type: ProviderType }
  listing: { id: string; title: string }
  assigned_worker: { id: string; name: string | null } | null
  crew: { id: string; display_name: string }[]
  service: {
    address: string
    latitude: number
    longitude: number
    notes: string | null
    location_source: LocationSource
    location_accuracy_m: number | null
  }
  duration_minutes: number | null
  attributes: Record<string, unknown>
  /** Null untuk pendamping (D300, H185), seperti payment, refund, dan late_payment. */
  price: OrderPrice | null
  response_deadline_at: string | null
  payment_deadline_at: string | null
  payment: OrderPayment | null
  accepted_at: string | null
  paid_at: string | null
  started_at: string | null
  completed_at: string | null
  settlement_due_at: string | null
  // H131: kolom kode verifikasi, relasi komplain dan ulasan, serta batas ulasan dari server.
  verification_expires_at: string | null
  verification_locked_until: string | null
  /** Usulan D385: sisa percobaan kode, hanya saat AWAITING_VERIFICATION; 0 selama terkunci. Selain itu null. */
  verification_attempts_left: number | null
  dispute: { id: string; status: DisputeStatus } | null
  /** D290: refund terbaru dari pembatalan atau putusan komplain. */
  refund: { amount: number; status: RefundStatus } | null
  /** D290, D119: pembayaran yang masuk setelah batas, direfund sistem. */
  late_payment: { amount: number; refund_status: RefundStatus } | null
  has_review: boolean
  /** Usulan D293: ulasan milik order ini beserta balasan penyedia. */
  review: OrderReview | null
  review_deadline_at: string | null
  cancelled_at: string | null
  cancelled_by: OrderActorType | null
  cancellation_reason: string | null
  created_at: string
  updated_at: string
}

/** Ulasan di OrderDto (usulan D293). Komentar dan balasan teks biasa, tidak pernah HTML. */
export interface OrderReview {
  id: string
  rating: number
  comment: string | null
  provider_reply: string | null
  provider_replied_at: string | null
  created_at: string
  /** false kalau disembunyikan admin (H183): tetap terbaca peserta order, diberi penanda. */
  is_visible: boolean
}

/** Satu baris GET /orders/:id/history (orders.mapper.ts toHistoryDto), urut naik dari server. */
export interface OrderHistoryEntry {
  id: string
  from_status: OrderStatus | null
  to_status: OrderStatus
  actor: OrderActorType
  changed_by_user_id: string | null
  reason: string | null
  created_at: string
}

/** GET dan POST /orders/:id/verification-code, hanya untuk client (D60, D111). */
export interface VerificationCodeDto {
  code: string
  expires_at: string
  locked_until: string | null
}

/** Pesan dalam order (order-messages.service.ts), juga payload event `order:message`. */
export interface OrderMessageDto {
  id: string
  order_id: string
  sender_user_id: string
  sender_role: OrderActorType
  sender_name: string
  content: string
  read_at: string | null
  created_at: string
}
