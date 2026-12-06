import type { RefundStatus } from "@/types/api/enums"

/**
 * Cermin `API_METHODS` di refunds.service.ts (D136 no. 1, usulan D140): metode yang dikembalikan lewat API
 * gateway. FAKE ikut supaya jalur API teruji dengan gateway palsu. Server tetap penentu; kalau cermin ini
 * meleset, server menjawab 409 REFUND_STATE_CONFLICT dan pesannya tampil biasa (H235).
 */
const API_METHODS: ReadonlySet<string> = new Set(["EWALLET", "FAKE"])
export const usesRefundApi = (method: string | null) => method !== null && API_METHODS.has(method)

export type RefundHint = "manual" | "gateway" | null

export interface RefundActions {
  /** Tandai selesai dengan catatan transfer: FAILED, atau REQUESTED non-API (completeManually). */
  canComplete: boolean
  /** Periksa status ke gateway: PROCESSING, atau REQUESTED lewat API (syncRefund). */
  canSync: boolean
  hint: RefundHint
}

export function refundActions(r: { status: RefundStatus; payment_method: string | null }): RefundActions {
  const api = usesRefundApi(r.payment_method)
  const canComplete = r.status === "FAILED" || (r.status === "REQUESTED" && !api)
  const canSync = r.status === "PROCESSING" || (r.status === "REQUESTED" && api)
  return { canComplete, canSync, hint: canComplete ? "manual" : canSync ? "gateway" : null }
}

export const REFUND_HINT_LABEL: Record<Exclude<RefundHint, null>, string> = {
  manual: "Perlu transfer manual",
  gateway: "Menunggu gateway",
}

export const NOTE_MIN = 5

/** Catatan transfer wajib (completeRefundSchema: 5 sampai 1000 karakter setelah trim). */
export function noteError(value: string): string | null {
  const length = value.trim().length
  if (length === 0) return "Tulis catatan transfer, misalnya nomor referensi bank"
  if (length < NOTE_MIN) return `Catatan minimal ${NOTE_MIN} karakter`
  return null
}
