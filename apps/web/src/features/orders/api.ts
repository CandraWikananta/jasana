import type { OrderStatus } from "@jasana/shared"
import { apiFetch } from "@/lib/api-client"
import type { DisputeCategory, DisputeDetail, DisputeDto, EvidenceDto } from "@/types/api/dispute"
import type { OrderDetail, OrderHistoryEntry, OrderOfferRecipient, OrderReview, OrderMessageDto, OrderPayment, VerificationCodeDto } from "@/types/api/order"
import type { CreateOrderBody } from "./order-form"

const path = (id: string, rest = "") => `/orders/${encodeURIComponent(id)}${rest}`

/** POST /orders. Body hanya pilihan; seluruh nominal dihitung ulang server (aturan web 2). */
export async function createOrder(body: CreateOrderBody): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>("/orders", { method: "POST", body: JSON.stringify(body) })).data
}

export async function getOrder(id: string): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>(path(id))).data
}

/** GET /orders per peran (`as`), `status` berupa daftar (usulan D280). */
export function listOrders(params: { as: "client" | "provider" | "worker"; status: OrderStatus[]; page: number; limit: number }) {
  return apiFetch<OrderDetail[]>("/orders", {
    query: { as: params.as, status: params.status.join(","), page: params.page, limit: params.limit },
  })
}

/**
 * POST /orders/:id/accept (T1). Pemilik selalu mengirim penanggung jawab; pendamping hanya Terjadwal (D69,
 * D70). Body kosong berarti klaim oleh penerima tawaran. Tanpa nominal apa pun (aturan web 2).
 */
export async function acceptOrder(id: string, body: { assigned_worker_id?: string; crew_worker_ids?: string[] }): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>(path(id, "/accept"), { method: "POST", body: JSON.stringify(body) })).data
}

/**
 * POST /orders/:id/decline-offer (D102): Lewati tawaran Sekarang. Tanpa body dan bukan transisi; kalau
 * seluruh penerima sudah melewati, server langsung mengakhiri order (D56).
 */
export async function declineOffer(id: string): Promise<{ order_id: string; declined: true; order_status: "EXPIRED" | "PENDING_ACCEPTANCE" }> {
  return (await apiFetch<{ order_id: string; declined: true; order_status: "EXPIRED" | "PENDING_ACCEPTANCE" }>(path(id, "/decline-offer"), { method: "POST" })).data
}

/** POST /orders/:id/reject (T2), hanya pemilik (D102). Alasan opsional dan tidak dikumpulkan (usulan D313). */
export async function rejectOrder(id: string): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>(path(id, "/reject"), { method: "POST", body: JSON.stringify({}) })).data
}

/** PATCH /orders/:id/assignment (D44), sebelum ON_THE_WAY. */
export async function changeAssignment(id: string, workerId: string): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>(path(id, "/assignment"), { method: "PATCH", body: JSON.stringify({ assigned_worker_id: workerId }) })).data
}

/** PUT /orders/:id/crew (D69): mengganti seluruh daftar pendamping, Terjadwal saja. */
export async function setCrew(id: string, workerIds: string[]): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>(path(id, "/crew"), { method: "PUT", body: JSON.stringify({ crew_worker_ids: workerIds }) })).data
}

/** GET /orders/:id/offers (D301): daftar penerima tawaran untuk dialog Terima pemilik. */
export async function listOrderOffers(id: string): Promise<OrderOfferRecipient[]> {
  return (await apiFetch<OrderOfferRecipient[]>(path(id, "/offers"))).data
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

/**
 * Aksi lapangan penanggung jawab (T8, T10, T12, T14, T16). Check-in hanya mengirim titik GPS mentah;
 * jarak dihitung server (aturan web 11). Body tanpa nominal apa pun.
 */
export type FieldStep = "depart" | "start" | "finish"
export async function runFieldStep(id: string, step: FieldStep): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>(path(id, `/${step}`), { method: "POST" })).data
}

export async function checkIn(id: string, body: { latitude: number; longitude: number; accuracy_meters: number | null }): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>(path(id, "/check-in"), { method: "POST", body: JSON.stringify(body) })).data
}

export async function verifyOrder(id: string, code: string): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>(path(id, "/verify"), { method: "POST", body: JSON.stringify({ code }) })).data
}

/** POST /orders/:id/cancel (T4, T7, T9, T11). Alasan opsional dan tidak dikumpulkan di W3b. */
export async function cancelOrder(id: string): Promise<OrderDetail> {
  return (await apiFetch<OrderDetail>(path(id, "/cancel"), { method: "POST", body: JSON.stringify({}) })).data
}

/** POST /orders/:id/review (D179). Body hanya rating dan komentar; sekali per order, tidak bisa diubah. */
/**
 * POST /providers/me/reviews/:id/reply (usulan D400, H236): balasan pemilik, sekali per ulasan. Respons ReviewDto
 * memuat seluruh field OrderReview.
 */
export async function replyToReview(reviewId: string, reply: string): Promise<OrderReview> {
  return (
    await apiFetch<OrderReview>(`/providers/me/reviews/${encodeURIComponent(reviewId)}/reply`, {
      method: "POST",
      body: JSON.stringify({ reply }),
    })
  ).data
}

export async function createReview(id: string, body: { rating: number; comment?: string }): Promise<OrderReview> {
  // ReviewDto milik sendiri memuat seluruh field OrderReview (reviews.service.ts toReviewDto).
  return (await apiFetch<OrderReview>(path(id, "/review"), { method: "POST", body: JSON.stringify(body) })).data
}

/** POST /orders/:id/disputes (T13, T15, T17, T19). JSON tanpa nominal; bukti diunggah terpisah (D80). */
export async function openDispute(id: string, body: { category: DisputeCategory; description: string }): Promise<DisputeDto> {
  return (await apiFetch<DisputeDto>(path(id, "/disputes"), { method: "POST", body: JSON.stringify(body) })).data
}

/** GET /disputes/:id. Bukti membawa signed URL berumur pendek, jangan disimpan lama. */
export async function getDispute(disputeId: string): Promise<DisputeDetail> {
  return (await apiFetch<DisputeDetail>(`/disputes/${encodeURIComponent(disputeId)}`)).data
}

/** POST /disputes/:id/evidences, multipart field `file`, satu berkas per request (D80). */
export async function uploadEvidence(disputeId: string, file: File): Promise<EvidenceDto> {
  const form = new FormData()
  form.append("file", file)
  return (await apiFetch<EvidenceDto>(`/disputes/${encodeURIComponent(disputeId)}/evidences`, { method: "POST", body: form })).data
}
