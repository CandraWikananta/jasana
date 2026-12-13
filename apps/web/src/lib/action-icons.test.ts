import { MessageSquare, Plus, ShoppingBag } from "lucide-react"
import { describe, expect, it } from "vitest"
import { ORDER_ACTION_ICON } from "@/features/orders/order-action-icons"
import { ACTION_ICON } from "./action-icons"

describe("ACTION_ICON (usulan D402)", () => {
  it("membedakan dua arti Pesan: memesan jasa dan pesan dalam order", () => {
    expect(ACTION_ICON.pesan).toBe(ShoppingBag)
    expect(ACTION_ICON.pesanDalamOrder).toBe(MessageSquare)
    expect(ACTION_ICON.pesan).not.toBe(ACTION_ICON.pesanDalamOrder)
  })

  it("setiap kunci memakai ikon sendiri", () => {
    // Aksi sejenis (Setujui, Terima, Ambil) memakai satu kunci, bukan dua kunci berikon sama.
    const byIcon = new Map<unknown, string[]>()
    for (const [key, icon] of Object.entries(ACTION_ICON)) byIcon.set(icon, [...(byIcon.get(icon) ?? []), key])
    const shared = [...byIcon.values()].filter((keys) => keys.length > 1)
    expect(shared).toEqual([])
  })
})

describe("ORDER_ACTION_ICON", () => {
  it("setiap aksi pesanan punya ikon dari tabel tunggal", () => {
    const table = new Set<unknown>(Object.values(ACTION_ICON))
    for (const [id, icon] of Object.entries(ORDER_ACTION_ICON)) {
      expect(icon, id).toBeDefined()
      expect(table.has(icon), id).toBe(true)
    }
  })

  it("Terima dan Ambil memakai ikon Setujui, Tambah bukti memakai Tambah", () => {
    expect(ORDER_ACTION_ICON.accept).toBe(ACTION_ICON.setujui)
    expect(ORDER_ACTION_ICON.claim).toBe(ACTION_ICON.setujui)
    expect(ORDER_ACTION_ICON.add_evidence).toBe(Plus)
  })

  it("Batalkan pesanan berbeda dari Tolak", () => {
    expect(ORDER_ACTION_ICON.cancel).not.toBe(ORDER_ACTION_ICON.reject)
  })
})
