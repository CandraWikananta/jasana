import { describe, expect, it } from "vitest"
import { attr, DARURAT, DEFS, MATERIAL } from "@/features/listings/editor/fixtures"
import { parseDecimal, specError, specErrors, toSpecDraft, toSpecPayload } from "./attribute-values"

const TEXT = attr({ attribute_key: "catatan", data_type: "TEXT", attribute_role: "SPEC", validation_rule: { min: 3, max: 10, regex: "^[a-z ]+$" } })
const NUMBER = attr({ attribute_key: "garansi_hari", data_type: "NUMBER", attribute_role: "SPEC", validation_rule: { min: 0, max: 90 } })
const DATE = attr({ attribute_key: "mulai", data_type: "DATE", attribute_role: "SPEC", is_required: true })
const MULTI = attr({
  attribute_key: "merek",
  data_type: "MULTISELECT",
  attribute_role: "SPEC",
  is_required: true,
  options: [
    { value: "Sharp", is_active: true, duration_minutes: null },
    { value: "LG", is_active: false, duration_minutes: null },
  ],
})

describe("toSpecDraft", () => {
  it("memisahkan nilai nonaktif dan key isian yang sudah tidak aktif", () => {
    const draft = toSpecDraft([MATERIAL, MULTI, NUMBER], { material: "Kabel lama", merek: ["Sharp", "LG"], garansi_hari: 7.5, ukuran_lama: "XL" })
    expect(draft.values).toEqual({ material: "", merek: ["Sharp"], garansi_hari: "7,5" })
    expect(draft.stale).toEqual({ material: ["Kabel lama"], merek: ["LG"] })
    expect(draft.droppedKeys).toEqual(["ukuran_lama"])
  })

  it("mengabaikan isian Pilihan dan memberi switch nilai awal Tidak", () => {
    const draft = toSpecDraft(DEFS, {})
    expect(Object.keys(draft.values)).toEqual(["material", "layanan_darurat"])
    expect(draft.values.layanan_darurat).toBe(false)
  })
})

describe("specError", () => {
  it("wajib: pesan per tipe, switch mati tetap terisi", () => {
    expect(specError(MATERIAL, "")).toBe("Pilih salah satu.")
    expect(specError(MULTI, [])).toBe("Pilih minimal satu.")
    expect(specError(DATE, "")).toBe("Wajib diisi.")
    expect(specError(DARURAT, false)).toBeNull()
  })

  it("batas angka, teks, pola, tanggal, dan nilai di luar daftar", () => {
    expect(parseDecimal("12,5")).toBe(12.5)
    expect(specError(NUMBER, "abc")).toBe("Isi dengan angka.")
    expect(specError(NUMBER, "91")).toBe("Maksimal 90.")
    expect(specError(NUMBER, "")).toBeNull()
    expect(specError(TEXT, "ab")).toBe("Minimal 3 karakter.")
    expect(specError(TEXT, "Abc")).toBe("Formatnya belum sesuai.")
    expect(specError(DATE, "2026-02-30x")).toBe("Pilih tanggal yang benar.")
    expect(specError(MULTI, ["LG"])).toBe("Pilih dari daftar yang tersedia.")
  })

  it("specErrors hanya isian Spesifikasi", () => {
    expect(specErrors(DEFS, { material: "", layanan_darurat: true })).toEqual({ material: "Pilih salah satu." })
  })
})

describe("toSpecPayload", () => {
  it("angka jadi number, kosong dan key lama tidak dikirim", () => {
    expect(toSpecPayload([MATERIAL, DARURAT, NUMBER, TEXT], { material: "Disediakan", layanan_darurat: false, garansi_hari: "7,5", catatan: "  ", lama: "x" })).toEqual({
      material: "Disediakan",
      layanan_darurat: false,
      garansi_hari: 7.5,
    })
  })
})
