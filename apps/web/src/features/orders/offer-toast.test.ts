import { describe, expect, it } from "vitest"
import { isWorkerOffer, shouldToastOffer } from "./offer-toast"

describe("toast tawaran di area lain (H193, usulan D374)", () => {
  it("tidak di area pekerja, karena beranda dan judul tab sudah menampilkannya", () => {
    expect(shouldToastOffer("/pekerja", false, false)).toBe(false)
    expect(shouldToastOffer("/pekerja/tugas/abc", false, false)).toBe(false)
    expect(shouldToastOffer("/pekerjaan", false, false)).toBe(true)
  })

  it("di area lain tampil, kecuali di HP saat dialog atau sheet terbuka (H151, H188)", () => {
    expect(shouldToastOffer("/pesanan", false, false)).toBe(true)
    expect(shouldToastOffer("/usaha/pesanan", false, true)).toBe(true)
    expect(shouldToastOffer("/pesanan", true, false)).toBe(true)
    expect(shouldToastOffer("/pesanan", true, true)).toBe(false)
  })

  it("hanya payload room user pekerja, bukan ringkasan untuk room usaha", () => {
    expect(isWorkerOffer({ order_id: "x", distance_meters: 500 })).toBe(true)
    expect(isWorkerOffer({ order_id: "x", recipient_count: 3 })).toBe(false)
  })
})
