import { describe, expect, it } from "vitest"
import { ApiError } from "@/lib/api-error"
import { CUSTOM, parseReportParams, rangeErrors, reportHref, serverRangeErrors } from "./report-params"

// 1 Des 2026 10.00 WITA
const NOW = new Date("2026-12-01T02:00:00.000Z")
const parse = (qs: string) => parseReportParams(new URLSearchParams(qs), NOW)

describe("parameter laporan admin", () => {
  it("bawaan: tab Transaksi, bulan berjalan WITA, halaman 1", () => {
    const s = parse("")
    expect(s).toMatchObject({ tab: "transaksi", kind: "transactions", pilihan: "2026-12", period: { from: "2026-12-01", to: "2026-12-31" }, page: 1 })
    expect(s.bulan).toHaveLength(12)
  })

  it("tab dan bulan dari URL; bulan di luar daftar jatuh ke bulan berjalan", () => {
    expect(parse("laporan=pekerja&bulan=2026-02")).toMatchObject({ kind: "workers", period: { from: "2026-02-01", to: "2026-02-28" } })
    expect(parse("bulan=2025-11").pilihan).toBe("2026-12")
    expect(parse("laporan=x").tab).toBe("transaksi")
  })

  it("rentang khusus yang sah diteruskan apa adanya", () => {
    const s = parse("laporan=pendapatan&dari=2026-01-01&sampai=2026-12-31&halaman=2")
    expect(s).toMatchObject({ pilihan: CUSTOM, period: { from: "2026-01-01", to: "2026-12-31" }, errors: {}, page: 2 })
  })

  it("rentang khusus tidak sah: laporan tidak diminta", () => {
    const s = parse("dari=2026-12-10&sampai=2026-12-01")
    expect(s.period).toBeNull()
    expect(s.errors.sampai).toBe("Tanggal akhir tidak boleh sebelum tanggal awal")
  })
})

describe("pemeriksaan rentang khusus", () => {
  it("366 hari boleh, 367 hari ditolak", () => {
    expect(rangeErrors("2028-01-01", "2028-12-31")).toEqual({}) // kabisat, 366 hari
    expect(rangeErrors("2026-01-01", "2027-01-02").sampai).toBe("Rentang paling panjang 366 hari")
  })

  it("satu hari (dari = sampai) sah", () => {
    expect(rangeErrors("2026-12-01", "2026-12-01")).toEqual({})
  })

  it("kosong dan tanggal mustahil ditandai per isian", () => {
    expect(rangeErrors("", "")).toEqual({ dari: "Pilih tanggal awal", sampai: "Pilih tanggal akhir" })
    expect(rangeErrors("2026-02-30", "2026-03-01").dari).toBe("Tanggal awal tidak sah")
  })
})

describe("URL laporan", () => {
  it("bawaan tidak ditulis", () => {
    expect(reportHref("/admin/laporan", { tab: "transaksi", bulan: "2026-12", currentMonth: "2026-12" })).toBe("/admin/laporan")
  })

  it("tab, bulan lain, rentang khusus, dan halaman", () => {
    expect(reportHref("/admin/laporan", { tab: "penyedia", bulan: "2026-11", currentMonth: "2026-12", page: 3 })).toBe(
      "/admin/laporan?laporan=penyedia&bulan=2026-11&halaman=3",
    )
    expect(reportHref("/admin/laporan", { tab: "transaksi", dari: "2026-01-01", sampai: "2026-01-31" })).toBe(
      "/admin/laporan?dari=2026-01-01&sampai=2026-01-31",
    )
  })
})

describe("galat 422 laporan ke isian tanggal (H215)", () => {
  const invalid = (path: string, message: string) => new ApiError(422, "VALIDATION_ERROR", [{ path, message }])
  it("path to dan from dipetakan ke sampai dan dari dengan pesan frontend", () => {
    expect(serverRangeErrors(invalid("to", "Rentang laporan paling panjang 366 hari"))).toEqual({ sampai: "Rentang paling panjang 366 hari" })
    expect(serverRangeErrors(invalid("to", "to tidak boleh sebelum from"))).toEqual({ sampai: "Tanggal akhir tidak boleh sebelum tanggal awal" })
    expect(serverRangeErrors(invalid("from", "Tanggal tidak sah"))).toEqual({ dari: "Tanggal awal tidak sah" })
  })
  it("galat lain tetap galat umum", () => {
    expect(serverRangeErrors(invalid("page", "page harus bilangan bulat"))).toBeNull()
    expect(serverRangeErrors(new ApiError(500, "INTERNAL_ERROR"))).toBeNull()
    expect(serverRangeErrors(new Error("x"))).toBeNull()
    expect(serverRangeErrors(null)).toBeNull()
  })
})
