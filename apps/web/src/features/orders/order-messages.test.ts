import type { OrderStatus } from "@jasana/shared"
import { describe, expect, it } from "vitest"
import type { OrderMessageDto } from "@/types/api/order"
import { getViewer } from "./order-actions"
import { IDS, ME, NOW, at, makeOrder } from "./order-actions.fixtures"
import { getMessageComposer, mergeMessages, senderLabel, unreadFromOtherSide } from "./order-messages"

const msg = (id: string, overrides: Partial<OrderMessageDto> = {}): OrderMessageDto => ({
  id,
  order_id: IDS.order,
  sender_user_id: IDS.client,
  sender_role: "CLIENT",
  sender_name: "Ni Made Ayu",
  content: `Pesan ${id}`,
  read_at: null,
  created_at: at(-10),
  ...overrides,
})

const composer = (status: OrderStatus, me = ME.client, extra = {}) => {
  const order = makeOrder({ status, ...extra })
  return getMessageComposer(order, getViewer(order, me), NOW)
}

describe("getMessageComposer (H70, H71)", () => {
  it("terbuka dari ACCEPTED sampai AWAITING_VERIFICATION", () => {
    for (const status of ["ACCEPTED", "PAID", "ON_THE_WAY", "ARRIVED", "IN_PROGRESS", "AWAITING_VERIFICATION"] as const) {
      expect(composer(status), status).toEqual({ canSend: true })
    }
  })

  it("COMPLETED terbuka sampai tepat sebelum settlement_due_at", () => {
    expect(composer("COMPLETED", ME.client, { settlement_due_at: at(1) })).toEqual({ canSend: true })
    expect(composer("COMPLETED", ME.client, { settlement_due_at: NOW.toISOString() }).canSend).toBe(false)
    expect(composer("COMPLETED", ME.client, { settlement_due_at: null }).canSend).toBe(false)
  })

  it("belum diterima dan status akhir punya teks berbeda; DISPUTED baca saja", () => {
    expect(composer("PENDING_ACCEPTANCE")).toEqual({ canSend: false, reason: "Pesan bisa dikirim setelah penyedia menerima pesanan." })
    for (const status of ["DISPUTED", "SETTLED", "CANCELLED", "REFUNDED", "REJECTED", "EXPIRED", "PAYMENT_EXPIRED"] as const) {
      expect(composer(status), status).toEqual({ canSend: false, reason: "Percakapan sudah ditutup" })
    }
  })

  it("hanya client, pemilik, dan penanggung jawab yang menulis", () => {
    expect(composer("PAID", ME.owner).canSend).toBe(true)
    expect(composer("PAID", ME.worker).canSend).toBe(true)
    expect(composer("PAID", ME.crew).canSend).toBe(false)
    expect(composer("PAID", ME.admin).canSend).toBe(false)
  })
})

describe("senderLabel (Matriks 3.2)", () => {
  const order = makeOrder()
  it("kamu, nama usaha, nama penanggung jawab, pelanggan", () => {
    expect(senderLabel(msg("1"), order, IDS.client)).toBe("Kamu")
    expect(senderLabel(msg("2", { sender_user_id: IDS.ownerUser, sender_role: "PROVIDER", sender_name: "Wayan" }), order, IDS.client)).toBe("Lensa Dewata Production")
    expect(senderLabel(msg("3", { sender_user_id: IDS.workerUser, sender_role: "WORKER", sender_name: "Putu Arsana" }), order, IDS.client)).toBe("Putu Arsana, penanggung jawab")
    expect(senderLabel(msg("4"), order, IDS.ownerUser)).toBe("Pelanggan")
  })
  it("pemilik tanpa nama usaha memakai nama pengirim", () => {
    const individual = makeOrder({ provider: { id: IDS.provider, business_name: null, provider_type: "INDIVIDUAL" } })
    expect(senderLabel(msg("5", { sender_user_id: IDS.ownerUser, sender_role: "PROVIDER", sender_name: "Ayu" }), individual, IDS.client)).toBe("Ayu")
  })
})

describe("mergeMessages", () => {
  it("urut naik menurut id bilangan, tanpa duplikat dari halaman yang bergeser", () => {
    const merged = mergeMessages([[msg("10"), msg("9")], [msg("9"), msg("8")], [msg("100")]])
    expect(merged.map((m) => m.id)).toEqual(["8", "9", "10", "100"])
  })
})

describe("unreadFromOtherSide", () => {
  const order = makeOrder()
  const messages = [
    msg("1"),
    msg("2", { sender_user_id: IDS.ownerUser, sender_role: "PROVIDER" }),
    msg("3", { sender_user_id: IDS.workerUser, sender_role: "WORKER" }),
    msg("4", { sender_user_id: IDS.workerUser, sender_role: "WORKER", read_at: at(-1) }),
  ]
  it("client: pesan sisi penyedia yang belum dibaca", () => {
    expect(unreadFromOtherSide(messages, getViewer(order, ME.client), IDS.client).map((m) => m.id)).toEqual(["2", "3"])
  })
  it("sisi penyedia: pesan client yang belum dibaca, bukan pesan rekan", () => {
    expect(unreadFromOtherSide(messages, getViewer(order, ME.owner), IDS.ownerUser).map((m) => m.id)).toEqual(["1"])
  })
})
