import { ALLOWED_TRANSITIONS, type OrderStatus } from "@jasana/shared"
import { describe, expect, it } from "vitest"
import type { OrderDetail, OrderOfferRecipient } from "@/types/api/order"
import type { ProviderWorker } from "@/types/api/provider"
import { openOfferCount, stripOfferPrefix, withOfferPrefix } from "./offer-title"
import { getViewer } from "./order-actions"
import { IDS, ME, NOW, at, makeOrder } from "./order-actions.fixtures"
import { getOrderBanner } from "./order-banner"
import { assignFailure, assigneeCandidates, crewCandidates, isOfferedTo, offerCandidates } from "./order-candidates"
import { earnsForProvider, parseTab, PROVIDER_ORDER_LIST, PROVIDER_ORDER_TABS, tabOf } from "./order-list"

// Logika murni area usaha W5a: banner kolom O, tab, kandidat penugasan, dan judul tab tawaran.

const STATUSES = Object.keys(ALLOWED_TRANSITIONS) as OrderStatus[]
const NOW_MODE = { booking_mode: "AVAILABLE_NOW", scheduled_at: null } as const

const ownerBanner = (overrides: Partial<OrderDetail>) => {
  const order = makeOrder(overrides)
  return getOrderBanner(order, getViewer(order, ME.owner), NOW)
}

describe("banner pemilik (kolom O, usulan D311)", () => {
  it("setiap status punya banner dengan judul dan isi", () => {
    for (const status of STATUSES) {
      const b = ownerBanner({ status })
      expect(b?.title, status).toBeTruthy()
      expect(b?.body, status).toBeTruthy()
    }
  })

  it("hitung mundur batas respons dan batas bayar pelanggan dari kolom server", () => {
    expect(ownerBanner({ status: "PENDING_ACCEPTANCE", response_deadline_at: at(30) })?.countdown).toEqual({ until: at(30), label: "Sisa waktu respons" })
    expect(ownerBanner({ status: "ACCEPTED", payment_deadline_at: at(10) })?.countdown).toEqual({ until: at(10), label: "Batas bayar pelanggan" })
    expect(ownerBanner({ status: "PENDING_ACCEPTANCE", response_deadline_at: at(-1) })).toMatchObject({ waiting: true })
  })

  it("Sekarang berbeda dari Terjadwal, dan pembatalan oleh pemilik disebut Kamu", () => {
    expect(ownerBanner({ status: "PENDING_ACCEPTANCE", ...NOW_MODE, response_deadline_at: at(4) })?.title).toBe("Tawaran pesanan sekarang")
    expect(ownerBanner({ status: "CANCELLED", cancelled_by: "PROVIDER", paid_at: null })?.body).toBe("Kamu membatalkan pesanan ini.")
    expect(ownerBanner({ status: "CANCELLED", cancelled_by: "CLIENT" })?.body).toBe("Pelanggan membatalkan pesanan ini. Dana dikembalikan ke pelanggan.")
  })

  it("dana ditahan sampai settlement_due_at, SETTLED menautkan saldo", () => {
    expect(ownerBanner({ status: "COMPLETED", settlement_due_at: at(60) })?.body).toMatch(/^Dana ditahan sampai .+WITA, lalu masuk saldo usaha\.$/)
    expect(ownerBanner({ status: "SETTLED" })?.link).toEqual({ href: "/usaha/saldo", label: "Lihat saldo" })
  })
})

describe("tab pesanan usaha (usulan D305)", () => {
  it("ke-15 status masuk tepat satu tab, Baru jadi bawaan", () => {
    const placed = PROVIDER_ORDER_TABS.flatMap((t) => t.statuses)
    expect([...placed].sort()).toEqual([...STATUSES].sort())
    expect(new Set(placed).size).toBe(placed.length)
    expect(parseTab(PROVIDER_ORDER_LIST, null)).toBe("baru")
    expect(parseTab(PROVIDER_ORDER_LIST, "semua")).toBe("baru")
    expect(parseTab(PROVIDER_ORDER_LIST, "selesai")).toBe("selesai")
    expect(tabOf(PROVIDER_ORDER_LIST, "baru").statuses).toEqual(["PENDING_ACCEPTANCE"])
  })

  it("pendapatan bersih tidak ditampilkan di status tab Dibatalkan (usulan D312)", () => {
    for (const s of ["PENDING_ACCEPTANCE", "PAID", "COMPLETED", "SETTLED", "DISPUTED"] as const) expect(earnsForProvider(s), s).toBe(true)
    for (const s of ["REJECTED", "EXPIRED", "PAYMENT_EXPIRED", "CANCELLED", "REFUNDED"] as const) expect(earnsForProvider(s), s).toBe(false)
  })
})

const LISTING = "40000000-0000-4000-8000-000000000001"
const worker = (id: string, overrides: Partial<ProviderWorker> = {}): ProviderWorker => ({
  id,
  display_name: `Pekerja ${id.slice(-1)}`,
  is_owner: false,
  membership_status: "ACTIVE",
  accepts_assignments: true,
  is_available: true,
  listings: [{ id: LISTING, title: "Dokumentasi acara", status: "ACTIVE" }],
  user: { id: `user-${id}`, full_name: `Pekerja ${id.slice(-1)}` },
  experience_note: null,
  created_at: "2026-11-01T00:00:00.000Z",
  approved_at: "2026-11-02T00:00:00.000Z",
  ...overrides,
})

describe("kandidat pekerja", () => {
  const order = makeOrder({ assigned_worker: { id: IDS.worker, name: "Putu" }, crew: [{ id: IDS.crew, display_name: "Kadek" }] })
  const workers = [
    worker(IDS.worker),
    worker(IDS.crew),
    worker("w-a"),
    worker("w-b", { accepts_assignments: false }),
    worker("w-c", { listings: [] }),
    worker("w-d", { membership_status: "RESIGNED" }),
    worker(IDS.ownerWorker, { is_owner: true, display_name: "Zaki" }),
  ]

  it("penanggung jawab: terpetakan, menerima penugasan, bukan PJ atau pendamping sekarang, pemilik dulu", () => {
    expect(assigneeCandidates(workers, order).map((c) => c.id)).toEqual([IDS.ownerWorker, "w-a"])
  })

  it("pendamping: pekerja ACTIVE selain penanggung jawab, tanpa syarat pemetaan (D69)", () => {
    const ids = crewCandidates(workers, IDS.worker).map((c) => c.id)
    expect(ids).toEqual(expect.arrayContaining(["w-a", "w-b", "w-c", IDS.crew, IDS.ownerWorker]))
    expect(ids).not.toContain(IDS.worker)
    expect(ids).not.toContain("w-d")
  })

  it("tawaran Sekarang: hanya OFFERED, terdekat dulu (D102)", () => {
    const offer = (worker_id: string, distance_meters: number, status: OrderOfferRecipient["status"]): OrderOfferRecipient => ({
      worker_id, name: worker_id, distance_meters, status, offered_at: at(-1), declined_at: null, sla_missed_at: null,
    })
    const offers = [offer("jauh", 4000, "OFFERED"), offer("tolak", 100, "DECLINED"), offer("dekat", 900, "OFFERED"), offer("telat", 50, "SLA_MISSED")]
    expect(offerCandidates(offers).map((c) => [c.id, c.distanceMeters])).toEqual([["dekat", 900], ["jauh", 4000]])
    expect(isOfferedTo(offers, "dekat")).toBe(true)
    expect(isOfferedTo(offers, "tolak")).toBe(false)
    expect(isOfferedTo(undefined, "dekat")).toBe(false)
  })
})

describe("galat dialog penugasan (Matriks 6)", () => {
  it("pekerja bermasalah: tetap terbuka; order berubah: ditutup; selebihnya pesan", () => {
    expect(assignFailure(409, "WORKER_SCHEDULE_CONFLICT")).toBe("pick_another")
    expect(assignFailure(409, "WORKER_HAS_INFLIGHT_ORDER")).toBe("pick_another")
    expect(assignFailure(422, "WORKER_NOT_MAPPED_TO_LISTING")).toBe("pick_another")
    expect(assignFailure(422, "WORKER_NOT_ASSIGNABLE")).toBe("pick_another")
    expect(assignFailure(409, "ORDER_ALREADY_CLAIMED")).toBe("stale")
    expect(assignFailure(409, "RESPONSE_DEADLINE_PASSED")).toBe("stale")
    expect(assignFailure(403, "FORBIDDEN_ACTOR")).toBe("stale")
    expect(assignFailure(422, "VALIDATION_ERROR")).toBe("message")
    expect(assignFailure(null, null)).toBe("message")
  })
})

describe("judul tab tawaran (usulan D309)", () => {
  it("hanya tawaran Sekarang yang masih menunggu dan belum lewat batas", () => {
    const orders = [
      makeOrder({ status: "PENDING_ACCEPTANCE", ...NOW_MODE, response_deadline_at: at(3) }),
      makeOrder({ status: "PENDING_ACCEPTANCE", ...NOW_MODE, response_deadline_at: at(-1) }),
      makeOrder({ status: "PENDING_ACCEPTANCE", response_deadline_at: at(60) }),
      makeOrder({ status: "ACCEPTED", ...NOW_MODE, response_deadline_at: at(3) }),
    ]
    expect(openOfferCount(orders, NOW)).toBe(1)
  })

  it("awalan tidak menumpuk dan hilang saat nol", () => {
    expect(withOfferPrefix("Usaha saya | Jasana", 2)).toBe("(2) Tawaran baru · Usaha saya | Jasana")
    expect(withOfferPrefix("(2) Tawaran baru · Usaha saya | Jasana", 1)).toBe("(1) Tawaran baru · Usaha saya | Jasana")
    expect(withOfferPrefix("(1) Tawaran baru · Usaha saya | Jasana", 0)).toBe("Usaha saya | Jasana")
    expect(stripOfferPrefix("Jasana")).toBe("Jasana")
  })
})
