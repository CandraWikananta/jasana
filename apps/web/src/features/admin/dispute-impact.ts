import type { DisputeDecision } from "@/types/api/admin"

export interface DisputeAmounts {
  total_amount: number
  platform_fee: number
  provider_earning: number
}

export interface DisputeImpact {
  toClient: number
  toProvider: number
  platformFee: number
}

/**
 * Pembagian uang per putusan (D133), salinan rumus server `partialSplit` (disputes.service.ts) dengan angka
 * order dari GET /disputes/:id. Bagian provider adalah selisih, jadi ketiga angka selalu berjumlah total.
 * shortcut: dua sumber rumus (server dan di sini), ganti dengan endpoint pratinjau backend kalau rumusnya berubah.
 * `refundAmount` di luar 0 < x < total menghasilkan null; server tetap penentu akhirnya.
 */
export function disputeImpact(order: DisputeAmounts, decision: DisputeDecision, refundAmount?: number): DisputeImpact | null {
  if (decision === "RELEASE") return { toClient: 0, toProvider: order.provider_earning, platformFee: order.platform_fee }
  if (decision === "REFUND") return { toClient: order.total_amount, toProvider: 0, platformFee: 0 }
  if (refundAmount === undefined || !Number.isInteger(refundAmount) || refundAmount <= 0 || refundAmount >= order.total_amount) return null
  // round(fee * x / total) setengah ke atas, dalam bilangan bulat supaya tidak ada galat pecahan.
  const feeRefunded = Math.floor((2 * order.platform_fee * refundAmount + order.total_amount) / (2 * order.total_amount))
  const providerShare = refundAmount - feeRefunded
  return { toClient: refundAmount, toProvider: order.provider_earning - providerShare, platformFee: order.platform_fee - feeRefunded }
}
