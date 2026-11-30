import { describe, expect, it } from "vitest"
import { NOW, at, makeOrder } from "./order-actions.fixtures"
import { DETAIL_POLL_MS, PAYMENT_POLL_MS, detailPollInterval, isAwaitingSystem, msToNextBoundary } from "./order-timing"

describe("msToNextBoundary", () => {
  it("batas terdekat yang belum lewat, plus satu detik", () => {
    const order = makeOrder({ status: "ACCEPTED", scheduled_at: at(600), payment_deadline_at: at(10), response_deadline_at: at(-5) })
    expect(msToNextBoundary(order, NOW)).toBe(10 * 60_000 + 1000)
  })

  it("jadwal ikut menjadi batas, supaya banner D299 muncul tanpa muat ulang (usulan D327)", () => {
    expect(msToNextBoundary(makeOrder({ status: "PAID", scheduled_at: at(5), depart_available_at: at(-55) }), NOW)).toBe(5 * 60_000 + 1000)
  })

  it("batas tepat di now masih dihitung, semua lewat berarti null", () => {
    expect(msToNextBoundary(makeOrder({ scheduled_at: null, settlement_due_at: NOW.toISOString() }), NOW)).toBe(1000)
    expect(msToNextBoundary(makeOrder({ scheduled_at: at(-120) }), NOW)).toBeNull()
  })
})

describe("isAwaitingSystem", () => {
  it("batas status ini lewat tapi status belum berubah", () => {
    expect(isAwaitingSystem(makeOrder({ status: "PENDING_ACCEPTANCE", response_deadline_at: at(-1) }), NOW)).toBe(true)
    expect(isAwaitingSystem(makeOrder({ status: "PENDING_ACCEPTANCE", response_deadline_at: at(1) }), NOW)).toBe(false)
    expect(isAwaitingSystem(makeOrder({ status: "ACCEPTED", payment_deadline_at: NOW.toISOString() }), NOW)).toBe(true)
    expect(isAwaitingSystem(makeOrder({ status: "COMPLETED", settlement_due_at: at(-1) }), NOW)).toBe(true)
  })

  it("kolom batas status lain tidak dihitung", () => {
    expect(isAwaitingSystem(makeOrder({ status: "PAID", payment_deadline_at: at(-60) }), NOW)).toBe(false)
  })
})

describe("detailPollInterval", () => {
  const paid = makeOrder({ status: "PAID" })

  it("hanya saat socket putus pada order hidup, atau menunggu sistem", () => {
    expect(detailPollInterval(paid, "connected", NOW, true)).toBe(false)
    expect(detailPollInterval(paid, "disconnected", NOW, true)).toBe(DETAIL_POLL_MS)
    expect(detailPollInterval(makeOrder({ status: "CANCELLED" }), "disconnected", NOW, true)).toBe(false)
    const lewat = makeOrder({ status: "ACCEPTED", payment_deadline_at: at(-1) })
    expect(detailPollInterval(lewat, "connected", NOW, true)).toBe(DETAIL_POLL_MS)
  })

  it("menunggu PAID setelah kembali dari invoice: 5 detik, hanya saat ACCEPTED dan halaman aktif", () => {
    const accepted = makeOrder({ status: "ACCEPTED", payment_deadline_at: at(30) })
    expect(detailPollInterval(accepted, "connected", NOW, true, true)).toBe(PAYMENT_POLL_MS)
    expect(detailPollInterval(accepted, "connected", NOW, false, true)).toBe(false)
    expect(detailPollInterval(paid, "connected", NOW, true, true)).toBe(false)
  })

  it("halaman yang ditinggalkan tidak pernah polling", () => {
    expect(detailPollInterval(paid, "disconnected", NOW, false)).toBe(false)
    expect(detailPollInterval(makeOrder({ status: "ACCEPTED", payment_deadline_at: at(-1) }), "connected", NOW, false)).toBe(false)
    expect(detailPollInterval(undefined, "disconnected", NOW, true)).toBe(false)
  })
})
