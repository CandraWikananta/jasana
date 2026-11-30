import type { OrderStatus } from "@jasana/shared"
import { describe, expect, it } from "vitest"
import { IDS, at, makeOrder } from "@/features/orders/order-actions.fixtures"
import type { OrderDetail } from "@/types/api/order"
import { DONE_TASK_STATUSES, OPEN_TASK_STATUSES, parseWorkerTaskTab, splitWorkerTasks } from "./worker-tasks"

let n = 0
const order = (status: OrderStatus, overrides: Partial<OrderDetail> = {}) =>
  makeOrder({ id: `30000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, status, ...overrides })
const NOW_MODE = { booking_mode: "AVAILABLE_NOW", scheduled_at: null } as const
const ids = (orders: OrderDetail[]) => orders.map((o) => o.id)

describe("splitWorkerTasks (usulan D319)", () => {
  it("penanggung jawab: Sekarang dan yang sedang di lapangan ke Aktif, Terjadwal yang belum berangkat ke Terjadwal", () => {
    const sekarang = order("PAID", NOW_MODE)
    const jalan = order("ON_THE_WAY")
    const besok = order("PAID", { scheduled_at: at(60 * 24) })
    const nanti = order("ACCEPTED", { scheduled_at: at(60) })
    const split = splitWorkerTasks([sekarang, jalan, besok, nanti], IDS.worker)
    expect(ids(split.aktif)).toEqual(ids([sekarang, jalan]))
    // Jadwal terdekat dulu, bukan urutan server.
    expect(ids(split.terjadwal)).toEqual(ids([nanti, besok]))
    expect(split.pendamping).toEqual([])
  })

  it("pendamping hanya di tab Pendamping, walaupun baris uangnya kosong (D300)", () => {
    const ikut = order("PAID", { price: null })
    const split = splitWorkerTasks([ikut], IDS.crew)
    expect(ids(split.pendamping)).toEqual(ids([ikut]))
    expect(split.aktif).toEqual([])
    expect(split.terjadwal).toEqual([])
  })

  it("baris tawaran dan status di luar daftar terbuka tidak masuk tab mana pun", () => {
    const tawaran = order("PENDING_ACCEPTANCE", { ...NOW_MODE, assigned_worker: null, crew: [] })
    const komplain = order("DISPUTED")
    const split = splitWorkerTasks([tawaran, komplain], IDS.worker)
    expect([...split.aktif, ...split.terjadwal, ...split.pendamping]).toEqual([])
  })

  it("pemilik yang juga penanggung jawab dibagi sama seperti pekerja lain", () => {
    const milikSendiri = order("PAID", { ...NOW_MODE, assigned_worker: { id: IDS.ownerWorker, name: "Pemilik" }, crew: [] })
    expect(ids(splitWorkerTasks([milikSendiri], IDS.ownerWorker).aktif)).toEqual(ids([milikSendiri]))
  })

  it("DISPUTED di Selesai, bukan di daftar terbuka; setiap status pasca-terima masuk tepat satu kelompok", () => {
    expect(DONE_TASK_STATUSES).toContain("DISPUTED")
    expect(OPEN_TASK_STATUSES.filter((s) => DONE_TASK_STATUSES.includes(s))).toEqual([])
  })
})

describe("parseWorkerTaskTab", () => {
  it("nilai asing jatuh ke Aktif", () => {
    expect(parseWorkerTaskTab("pendamping")).toBe("pendamping")
    expect(parseWorkerTaskTab("x")).toBe("aktif")
    expect(parseWorkerTaskTab(null)).toBe("aktif")
  })
})
