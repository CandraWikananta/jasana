import { describe, expect, it } from "vitest"
import type { OwnerOptionPrice } from "@/types/api/listing"
import { DEFS, PEKERJAAN, TITIK } from "./fixtures"
import { previewPrices, priceDraftErrors, samePrices, toOptionPricesBody, toPriceDraft } from "./option-price-rows"

const price = (partial: Partial<OwnerOptionPrice> & Pick<OwnerOptionPrice, "attribute_key" | "option_value">): OwnerOptionPrice => ({
  label: partial.attribute_key,
  data_type: "SELECT",
  pricing_mode: "FLAT_PER_OPTION",
  unit: null,
  price_delta: 0,
  duration_minutes: null,
  is_offered: true,
  ...partial,
})

describe("toPriceDraft", () => {
  it("satu baris per nilai aktif, nilai lama nonaktif yang masih ditawarkan, dan isian Pilihan yang sudah tidak aktif", () => {
    const { groups, retired } = toPriceDraft(DEFS, [
      price({ attribute_key: "jenis_pekerjaan", option_value: "Ganti MCB", price_delta: 50000 }),
      price({ attribute_key: "jenis_pekerjaan", option_value: "Bongkar panel", price_delta: 90000 }),
      price({ attribute_key: "jenis_pekerjaan", option_value: "Pasang stopkontak", price_delta: 10000, is_offered: false }),
      price({ attribute_key: "paket_lama", option_value: null, label: "Paket lama" }),
    ])
    expect(groups.map((g) => g.def.attribute_key)).toEqual(["jenis_pekerjaan", "jumlah_titik"])
    expect(groups[0]!.rows).toEqual([
      { option_value: "Pasang stopkontak", offered: false, delta: "10000", duration_minutes: null, inactive: false },
      { option_value: "Ganti MCB", offered: true, delta: "50000", duration_minutes: null, inactive: false },
      { option_value: "Bongkar panel", offered: false, delta: "90000", duration_minutes: null, inactive: true },
    ])
    expect(groups[1]!.rows).toEqual([{ option_value: null, offered: false, delta: "", duration_minutes: null, inactive: false }])
    expect(retired).toEqual([{ label: "Paket lama", option_value: null }])
  })
})

describe("body, galat, dan pratinjau", () => {
  const { groups } = toPriceDraft(DEFS, [])
  const draft = structuredClone(groups)
  draft[0]!.rows[1] = { ...draft[0]!.rows[1]!, offered: true, delta: "50.000" }
  draft[1]!.rows[0] = { ...draft[1]!.rows[0]!, offered: true, delta: "" }

  it("hanya baris dicentang, harga dari digit", () => {
    const ok = structuredClone(draft)
    ok[1]!.rows[0]!.delta = "15000"
    expect(toOptionPricesBody(ok)).toEqual([
      { attribute_key: "jenis_pekerjaan", option_value: "Ganti MCB", price_delta: 50000 },
      { attribute_key: "jumlah_titik", option_value: null, price_delta: 15000 },
    ])
  })

  it("Pilihan wajib tanpa nilai ditawarkan, dan harga kosong pada baris dicentang", () => {
    expect(priceDraftErrors(groups)).toEqual({ [PEKERJAAN.attribute_key]: "Tawarkan minimal satu nilai." })
    expect(priceDraftErrors(draft)).toEqual({ [`${TITIK.attribute_key}:`]: "Isi harganya. Tulis 0 kalau sudah termasuk harga dasar." })
  })

  it("pratinjau melewati baris tanpa harga", () => {
    expect(previewPrices(draft).map((p) => [p.attribute_key, p.option_value, p.price_delta])).toEqual([["jenis_pekerjaan", "Ganti MCB", 50000]])
  })

  it("samePrices tidak peduli urutan dan mengabaikan nilai nonaktif", () => {
    expect(samePrices(groups, structuredClone(groups))).toBe(true)
    expect(samePrices(groups, draft)).toBe(false)
  })
})
