import { describe, expect, it } from "vitest"
import { disputeImpact } from "./dispute-impact"

const B = { total_amount: 140_000, platform_fee: 14_000, provider_earning: 126_000 }
const sum = (i: { toClient: number; toProvider: number; platformFee: number }) => i.toClient + i.toProvider + i.platformFee

describe("disputeImpact (D133)", () => {
  it("lepas dana: penyedia menerima earning, komisi tetap", () => {
    expect(disputeImpact(B, "RELEASE")).toEqual({ toClient: 0, toProvider: 126_000, platformFee: 14_000 })
  })

  it("kembalikan penuh: komisi ikut kembali (D29)", () => {
    expect(disputeImpact(B, "REFUND")).toEqual({ toClient: 140_000, toProvider: 0, platformFee: 0 })
  })

  it("sebagian Rp40.000 pada order B", () => {
    expect(disputeImpact(B, "PARTIAL", 40_000)).toEqual({ toClient: 40_000, toProvider: 90_000, platformFee: 10_000 })
  })

  it("pembulatan setengah ke atas seperti ROUND_HALF_UP server", () => {
    // fee*x/total = 5000*25/50000 = 2,5 -> 3
    expect(disputeImpact({ total_amount: 50_000, platform_fee: 5_000, provider_earning: 45_000 }, "PARTIAL", 25)).toEqual({
      toClient: 25,
      toProvider: 45_000 - 22,
      platformFee: 4_997,
    })
    // 2,4 -> 2
    expect(disputeImpact({ total_amount: 50_000, platform_fee: 5_000, provider_earning: 45_000 }, "PARTIAL", 24)?.platformFee).toBe(4_998)
  })

  it("jumlah ketiga bagian selalu sama dengan total", () => {
    const order = { total_amount: 137_500, platform_fee: 13_750, provider_earning: 123_750 }
    for (const x of [1, 7, 333, 68_751, 137_499]) expect(sum(disputeImpact(order, "PARTIAL", x)!)).toBe(order.total_amount)
  })

  it("nominal di luar 0 < x < total atau bukan bulat ditolak", () => {
    for (const x of [undefined, 0, -1, 140_000, 150_000, 10.5]) expect(disputeImpact(B, "PARTIAL", x)).toBeNull()
  })
})
