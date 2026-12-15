import { QueryClient } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { saveOrderDraft, takeOrderDraft } from "./order-draft"
import type { OrderFormValues } from "./order-form"

const draft = { service_notes: "pagar hijau", date: "2026-12-20" } as OrderFormValues

describe("titipan isian formulir pesan (usulan D429)", () => {
  let client: QueryClient
  beforeEach(() => {
    vi.useFakeTimers()
    client = new QueryClient()
  })
  afterEach(() => {
    client.clear()
    vi.useRealTimers()
  })

  it("dibaca per jasa lalu dihapus", () => {
    saveOrderDraft(client, "a", draft)
    expect(takeOrderDraft(client, "b")).toBeUndefined()
    expect(takeOrderDraft(client, "a")).toEqual(draft)
    // Pemasangan ulang oleh ResetOnLeave masih mendapat isian yang sama.
    expect(takeOrderDraft(client, "a")).toEqual(draft)
    vi.advanceTimersByTime(1500)
    expect(takeOrderDraft(client, "a")).toBeUndefined()
  })

  it("titipan yang lebih baru tidak ikut terhapus", () => {
    saveOrderDraft(client, "a", draft)
    takeOrderDraft(client, "a")
    const newer = { ...draft, service_notes: "rumah kedua" }
    saveOrderDraft(client, "a", newer)
    vi.advanceTimersByTime(1500)
    expect(takeOrderDraft(client, "a")).toEqual(newer)
  })

  it("kedaluwarsa setelah 15 menit dan hilang saat cache dikosongkan (keluar akun)", () => {
    saveOrderDraft(client, "a", draft)
    vi.advanceTimersByTime(16 * 60_000)
    expect(takeOrderDraft(client, "a")).toBeUndefined()
    saveOrderDraft(client, "a", draft)
    client.clear()
    expect(takeOrderDraft(client, "a")).toBeUndefined()
  })
})
