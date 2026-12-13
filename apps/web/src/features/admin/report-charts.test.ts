import { describe, expect, it } from "vitest"
import type { ProviderReportRow, RevenueFigures, TransactionFigures, TransactionRow } from "@/types/api/admin"
import { barWidth, flowLabel, isEmptyTotals, outcomeBars, peakDay, revenueFlow, topProviders, transactionSummary } from "./report-charts"

const tx = (tanggal: string, masuk: number, selesai = 0): TransactionRow => ({
  tanggal,
  order_masuk: masuk,
  order_masuk_available_now: 0,
  order_masuk_scheduled: masuk,
  order_dibayar: 0,
  nilai_dibayar: 0,
  order_selesai: selesai,
  order_batal: 0,
  order_direfund: 0,
})

const txTotals = (over: Partial<TransactionFigures> = {}): TransactionFigures => ({
  order_masuk: 0,
  order_masuk_available_now: 0,
  order_masuk_scheduled: 0,
  order_dibayar: 0,
  nilai_dibayar: 0,
  order_selesai: 0,
  order_batal: 0,
  order_direfund: 0,
  ...over,
})

const revenue = (over: Partial<RevenueFigures>): RevenueFigures => ({
  jumlah_order: 0,
  nilai_harga_dasar: 0,
  nilai_opsi_tambahan: 0,
  nilai_transaksi: 0,
  fee_dipungut: 0,
  fee_dikembalikan: 0,
  pendapatan_bersih: 0,
  dana_dilepas_ke_penyedia: 0,
  dikembalikan_ke_client: 0,
  ...over,
})

describe("periode kosong dan hari tertinggi", () => {
  it("totals seluruhnya nol berarti kosong", () => {
    expect(isEmptyTotals(txTotals())).toBe(true)
    expect(isEmptyTotals(txTotals({ order_batal: 1 }))).toBe(false)
  })

  it("hari tertinggi yang pertama saat seri, null kalau semua nol", () => {
    const rows = [tx("2026-12-01", 0), tx("2026-12-02", 5), tx("2026-12-03", 5)]
    expect(peakDay(rows, "order_masuk")).toEqual({ tanggal: "2026-12-02", value: 5 })
    expect(peakDay([tx("2026-12-01", 0)], "order_masuk")).toBeNull()
  })

  it("ringkasan memakai total server, bukan jumlah ulang baris", () => {
    // Total sengaja berbeda dari jumlah baris: yang dibaca harus angka server.
    const text = transactionSummary([tx("2026-12-05", 12, 3)], txTotals({ order_masuk: 140, order_selesai: 90 }))
    expect(text).toBe("Tertinggi 12 pesanan masuk pada 5 Des. Total periode 140 pesanan masuk dan 90 pesanan selesai.")
  })
})

describe("hasil pesanan", () => {
  it("selesai teal, batal dan dana dikembalikan netral", () => {
    const bars = outcomeBars(txTotals({ order_dibayar: 4, order_selesai: 3, order_batal: 2, order_direfund: 1 }))
    expect(bars.map((b) => [b.label, b.value, b.tone])).toEqual([
      ["Dibayar", 4, "pembanding"],
      ["Selesai", 3, "berhasil"],
      ["Batal", 2, "akhir"],
      ["Dana dikembalikan", 1, "akhir"],
    ])
  })
})

describe("aliran nilai transaksi (penyesuaian 1 R3)", () => {
  it("seimbang: tiga bagian, persen dari nilai transaksi, tanpa selisih", () => {
    const flow = revenueFlow(revenue({ nilai_transaksi: 1_000_000, pendapatan_bersih: 100_000, dana_dilepas_ke_penyedia: 850_000, dikembalikan_ke_client: 50_000 }))!
    expect(flow.selisih).toBe(0)
    expect(flow.parts.map((p) => [p.key, p.persen])).toEqual([
      ["pendapatan_bersih", 10],
      ["dana_dilepas_ke_penyedia", 85],
      ["dikembalikan_ke_client", 5],
    ])
    expect(flowLabel(flow.parts[0]!)).toBe("Pendapatan bersih Rp100.000 (10%)")
  })

  it("selisih: bagian keempat bernada sisa, seluruh bagian tetap 100%", () => {
    const flow = revenueFlow(revenue({ nilai_transaksi: 1_000_000, pendapatan_bersih: 100_000, dana_dilepas_ke_penyedia: 700_000, dikembalikan_ke_client: 0 }))!
    expect(flow.selisih).toBe(200_000)
    expect(flow.parts.at(-1)).toMatchObject({ key: "selisih", label: "Selisih pencatatan", value: 200_000, tone: "sisa", persen: 20 })
    expect(flow.parts.reduce((sum, p) => sum + p.persen, 0)).toBe(100)
  })

  it("bagian melebihi nilai transaksi juga tampil sebagai selisih", () => {
    const flow = revenueFlow(revenue({ nilai_transaksi: 100, pendapatan_bersih: 10, dana_dilepas_ke_penyedia: 100 }))!
    expect(flow.selisih).toBe(-10)
    expect(flow.parts.at(-1)).toMatchObject({ key: "selisih", value: 10 })
  })

  it("tanpa dana cair: null", () => {
    expect(revenueFlow(revenue({}))).toBeNull()
  })
})

describe("penyedia teratas dan lebar batang", () => {
  const row = (id: string, masuk: number) => ({ provider_profile_id: id, order_masuk: masuk }) as ProviderReportRow
  it("hanya halaman 1, tanpa penyedia yang tidak punya pesanan masuk, maksimal 10", () => {
    const rows = [...Array.from({ length: 12 }, (_, i) => row(`p${i}`, 20 - i)), row("nol", 0)]
    expect(topProviders(rows, 1).map((r) => r.provider_profile_id)).toEqual(rows.slice(0, 10).map((r) => r.provider_profile_id))
    expect(topProviders(rows, 2)).toEqual([])
    expect(topProviders([row("nol", 0)], 1)).toEqual([])
  })

  it("lebar relatif nilai terbesar, nilai kecil minimal 2%", () => {
    expect(barWidth(50, 100)).toBe(50)
    expect(barWidth(1, 1000)).toBe(2)
    expect(barWidth(0, 100)).toBe(0)
  })
})
