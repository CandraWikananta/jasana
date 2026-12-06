import { describe, expect, it } from "vitest"
import type { OwnerOptionPrice } from "@/types/api/listing"
import { DEFS, ownerListing } from "./fixtures"
import { canPublish, publishRules } from "./publish-rules"

const offered: OwnerOptionPrice = {
  attribute_key: "jenis_pekerjaan",
  label: "Jenis pekerjaan",
  data_type: "SELECT",
  pricing_mode: "FLAT_PER_OPTION",
  unit: null,
  option_value: "Ganti MCB",
  price_delta: 0,
  duration_minutes: null,
  is_offered: true,
}

const unmet = (rules: ReturnType<typeof publishRules>) => rules.filter((r) => !r.met).map((r) => r.id)

describe("publishRules (D92)", () => {
  const ready = ownerListing({ option_prices: [offered], workers: [{ id: "w1", display_name: "Pemilik" }] })

  it("terpenuhi semua: bisa ditayangkan dari DRAFT dan INACTIVE, tidak dari SUSPENDED", () => {
    const rules = publishRules({ listing: ready, defs: DEFS, providerType: "BUSINESS", dirty: [] })
    expect(unmet(rules)).toEqual([])
    expect(canPublish(ready, rules)).toBe(true)
    expect(canPublish({ ...ready, status: "INACTIVE" }, rules)).toBe(true)
    expect(canPublish({ ...ready, status: "SUSPENDED" }, rules)).toBe(false)
  })

  it("jasa baru tanpa harga Pilihan dan tanpa pekerja", () => {
    expect(unmet(publishRules({ listing: ownerListing(), defs: DEFS, providerType: "BUSINESS", dirty: [] }))).toEqual(["options", "worker"])
  })

  it("nilai tersimpan yang sudah nonaktif, key lama, atau isian wajib kosong menggagalkan Spesifikasi", () => {
    const check = (attributes: Record<string, unknown>) =>
      unmet(publishRules({ listing: { ...ready, attributes }, defs: DEFS, providerType: "BUSINESS", dirty: [] }))
    expect(check({ material: "Kabel lama", layanan_darurat: true })).toEqual(["spec"])
    expect(check({ material: "Disediakan", layanan_darurat: true, ukuran: "XL" })).toEqual(["spec"])
    expect(check({ layanan_darurat: true })).toEqual(["spec"])
  })

  it("harga yang tidak ditawarkan tidak dihitung", () => {
    const listing = { ...ready, option_prices: [{ ...offered, is_offered: false }] }
    expect(unmet(publishRules({ listing, defs: DEFS, providerType: "BUSINESS", dirty: [] }))).toEqual(["options"])
  })

  it("sub-kategori nonaktif dan perubahan belum disimpan", () => {
    const rules = publishRules({ listing: ready, defs: null, providerType: "INDIVIDUAL", dirty: ["pilihan"] })
    expect(unmet(rules)).toEqual(["subcategory", "unsaved"])
    expect(rules.find((r) => r.id === "unsaved")?.label).toBe("Simpan dulu: Pilihan dan harga")
  })
})
