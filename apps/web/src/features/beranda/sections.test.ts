import { describe, expect, it } from "vitest"
import type { Category } from "@/types/api/catalog"
import type { ListingCard } from "@/types/api/listing"
import { MAX_SECTIONS, pickSections, sectionHref } from "./sections"

const cat = (n: number): Category => ({
  id: `c${n}`,
  name: `Kategori ${n}`,
  slug: `k${n}`,
  description: null,
  icon_name: n % 2 ? "wrench" : null,
  icon_url: null,
  display_order: n,
  is_active: true,
})
const listings = (count: number, prefix: string) =>
  Array.from({ length: count }, (_, i) => ({ id: `${prefix}-${i}` }) as ListingCard)

describe("pickSections (usulan D412)", () => {
  it("kategori tanpa jasa dibuang, urutan API dipertahankan", () => {
    const result = pickSections([cat(1), cat(2), cat(3)], [listings(2, "a"), [], listings(1, "c")])
    expect(result.map((s) => s.id)).toEqual(["c1", "c3"])
    expect(result[0]).toMatchObject({ name: "Kategori 1", icon_name: "wrench" })
  })

  it("paling banyak empat kartu per bagian", () => {
    expect(pickSections([cat(1)], [listings(7, "a")])[0]!.listings).toHaveLength(4)
  })

  it("paling banyak enam bagian, dihitung setelah kategori kosong dibuang", () => {
    const cats = Array.from({ length: 9 }, (_, i) => cat(i))
    const per = cats.map((c, i) => (i === 0 ? [] : listings(1, c.id)))
    const result = pickSections(cats, per)
    expect(result).toHaveLength(MAX_SECTIONS)
    expect(result[0]!.id).toBe("c1")
  })

  it("tanpa kategori atau tanpa jasa sama sekali: kosong", () => {
    expect(pickSections([], [])).toEqual([])
    expect(pickSections([cat(1)], [[]])).toEqual([])
  })
})

describe("sectionHref", () => {
  it("pencarian berfilter kategori, urut terpopuler", () => {
    expect(sectionHref("abc")).toBe("/cari?category_id=abc&sort=popular")
  })
})
