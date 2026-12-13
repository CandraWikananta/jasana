import { describe, expect, it } from "vitest"
import type { Attribute } from "@/types/api/catalog"
import { attributeKeyFrom, catalogSubParam, findSubcategory, optionsError, otherActiveTimed, pricingModeFor, slugify, TYPES_FOR_ROLE } from "./catalog-rules"

const opt = (value: string, duration = "", is_active = true) => ({ value, duration, is_active })

describe("pricingModeFor (D72)", () => {
  it("menghasilkan satu-satunya kombinasi sah untuk setiap peran dan tipe yang boleh", () => {
    expect(TYPES_FOR_ROLE.SPEC.map((t) => pricingModeFor("SPEC", t))).toEqual(Array(6).fill("NONE"))
    expect(pricingModeFor("OPTION", "NUMBER")).toBe("PER_UNIT")
    expect(pricingModeFor("OPTION", "SELECT")).toBe("FLAT_PER_OPTION")
    expect(pricingModeFor("OPTION", "MULTISELECT")).toBe("FLAT_PER_OPTION")
    expect(pricingModeFor("OPTION", "BOOLEAN")).toBe("FLAT_PER_OPTION")
    expect(TYPES_FOR_ROLE.OPTION).not.toContain("TEXT")
    expect(TYPES_FOR_ROLE.OPTION).not.toContain("DATE")
  })
})

describe("optionsError", () => {
  it("kosong, nilai kosong, kembar, dan tanpa nilai aktif ditolak", () => {
    expect(optionsError([], false)).toMatch(/minimal satu/)
    expect(optionsError([opt(" ")], false)).toMatch(/kosong/)
    expect(optionsError([opt("SUV"), opt("SUV ")], false)).toMatch(/kembar/)
    expect(optionsError([opt("SUV", "", false)], false)).toMatch(/aktif/)
    expect(optionsError([opt("Sedan"), opt("SUV")], false)).toBeNull()
  })

  it("D103: berdurasi berarti setiap nilai aktif wajib 15 sampai 720 menit, nilai nonaktif boleh kosong", () => {
    expect(optionsError([opt("2 Jam", "120"), opt("4 Jam")], true)).toMatch(/Isi durasi untuk “4 Jam”/)
    expect(optionsError([opt("2 Jam", "120"), opt("Dua Hari", "", false)], true)).toBeNull()
    expect(optionsError([opt("2 Jam", "120"), opt("Dua Hari", "2880", false)], true)).toMatch(/15 sampai 720/)
    expect(optionsError([opt("Sebentar", "14")], true)).toMatch(/15 sampai 720/)
    expect(optionsError([opt("Setengah", "30.5")], true)).toMatch(/15 sampai 720/)
    expect(optionsError([opt("Penuh", "720")], true)).toBeNull()
  })
})

describe("otherActiveTimed (D100 aturan 2, D103 aturan 3)", () => {
  const attr = (id: string, timed: boolean, is_active = true) =>
    ({ id, is_active, options: [{ value: "a", is_active: true, duration_minutes: timed ? 60 : null }] }) as Attribute
  it("hanya menghitung atribut berdurasi lain yang aktif", () => {
    expect(otherActiveTimed([attr("a", true)], "a")).toBeNull()
    expect(otherActiveTimed([attr("a", true, false), attr("b", false)], null)).toBeNull()
    expect(otherActiveTimed([attr("a", true), attr("b", false)], "b")?.id).toBe("a")
  })
})

describe("slug dan kunci", () => {
  it("slug huruf kecil bertanda hubung, kunci snake_case diawali huruf", () => {
    expect(slugify("  Uji W7b Layanan! ")).toBe("uji-w7b-layanan")
    expect(slugify("Rias Pengantin & Wisuda")).toBe("rias-pengantin-wisuda")
    expect(attributeKeyFrom("Luas area (m²)")).toBe("luas_area_m2")
    expect(attributeKeyFrom("4 Jam")).toBe("isian_4_jam")
    expect(attributeKeyFrom("!!!")).toBe("")
  })
})

describe("tabel bertingkat katalog (D418)", () => {
  const SUB = "c1dc5407-d24a-4166-a544-e213cd22341e"
  const tree = [
    { id: "k1", subcategories: [{ id: "s1" }] },
    { id: "k2", subcategories: [{ id: SUB }] },
  ]

  it("menemukan sub-kategori beserta kategorinya", () => {
    expect(findSubcategory(tree, SUB)).toEqual({ category: tree[1], subcategory: { id: SUB } })
    expect(findSubcategory(tree, "tidak-ada")).toBeNull()
  })

  it("?sub= hanya menerima UUID", () => {
    expect(catalogSubParam(new URLSearchParams(`sub=${SUB.toUpperCase()}`))).toBe(SUB)
    expect(catalogSubParam(new URLSearchParams("sub=abc"))).toBeNull()
    expect(catalogSubParam(new URLSearchParams(""))).toBeNull()
  })
})
