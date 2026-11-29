import { ALLOWED_TRANSITIONS, type OrderStatus } from "@jasana/shared"
import { describe, expect, it } from "vitest"
import { nextPage, ORDER_TABS, parseOrderTab, statusesOf } from "./order-list"

describe("tab daftar pesanan", () => {
  it("ke-15 status masuk tepat satu tab", () => {
    const all = Object.keys(ALLOWED_TRANSITIONS) as OrderStatus[]
    const placed = ORDER_TABS.flatMap((t) => t.statuses)
    expect([...placed].sort()).toEqual([...all].sort())
    expect(new Set(placed).size).toBe(placed.length)
  })

  it("komplain berjalan, selesai dan dana cair di Selesai", () => {
    expect(statusesOf("berjalan")).toContain("DISPUTED")
    expect(statusesOf("selesai")).toEqual(["COMPLETED", "SETTLED"])
    expect(statusesOf("dibatalkan")).toContain("REFUNDED")
  })

  it("tab dari URL, nilai asing jatuh ke Berjalan", () => {
    expect(parseOrderTab("selesai")).toBe("selesai")
    expect(parseOrderTab("semua")).toBe("berjalan")
    expect(parseOrderTab(null)).toBe("berjalan")
  })

  it("halaman berikutnya hanya kalau masih ada sisa", () => {
    expect(nextPage(20, 1, 45)).toBe(2)
    expect(nextPage(45, 3, 45)).toBeUndefined()
    expect(nextPage(0, 1, 0)).toBeUndefined()
    expect(nextPage(20, 1, undefined)).toBeUndefined()
  })
})
