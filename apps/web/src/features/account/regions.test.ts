import { readdirSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import PROVINCES from "./provinces.json"
import { filterRegions, findRegion, PROVINCE_NAMES, provinceCode, type ProvinceRegions } from "./regions"

const dir = fileURLToPath(new URL("../../../public/wilayah/", import.meta.url))
const load = (code: string) => JSON.parse(readFileSync(`${dir}${code}.json`, "utf8")) as ProvinceRegions
const citiesOf = (province: string) => Object.keys(load(provinceCode(province)!))

describe("data wilayah (usulan D427)", () => {
  it("38 provinsi, 514 kabupaten/kota, 7.285 kecamatan, satu berkas per provinsi", () => {
    expect(readdirSync(dir).filter((f) => f.endsWith(".json")).sort()).toEqual(PROVINCES.map((p) => `${p.code}.json`).sort())
    const all = PROVINCES.map((p) => load(p.code))
    expect(PROVINCES).toHaveLength(38)
    expect(all.flatMap((p) => Object.keys(p))).toHaveLength(514)
    expect(all.flatMap((p) => Object.values(p).flat())).toHaveLength(7285)
  })

  it("setiap nama muat di kolom 100 karakter, tanpa kembar, dan menemukan dirinya sendiri", () => {
    for (const { code } of PROVINCES) {
      const regions = load(code)
      const cities = Object.keys(regions)
      for (const city of cities) {
        expect(city.length).toBeLessThanOrEqual(100)
        expect(findRegion(cities, city, "city")).toBe(city)
        const districts = regions[city]!
        expect(new Set(districts).size, city).toBe(districts.length)
        expect(districts.length, city).toBeGreaterThan(0)
        for (const district of districts) {
          expect(district.length).toBeLessThanOrEqual(100)
          expect(findRegion(districts, district, "district"), `${city}: ${district}`).toBe(district)
        }
      }
    }
  })
})

describe("findRegion", () => {
  it("mengabaikan huruf besar, tanda baca, dan sebutan tingkat", () => {
    expect(findRegion(PROVINCE_NAMES, " BALI ", "province")).toBe("Bali")
    expect(findRegion(PROVINCE_NAMES, "Provinsi Bali", "province")).toBe("Bali")
    expect(findRegion(citiesOf("Bali"), "Denpasar", "city")).toBe("Kota Denpasar")
    expect(findRegion(citiesOf("Bali"), "Kab. Badung", "city")).toBe("Kabupaten Badung")
    expect(findRegion(["Denpasar Selatan"], "Kec. Denpasar Selatan", "district")).toBe("Denpasar Selatan")
  })

  it("mengenali sebutan sehari-hari Jakarta dan Yogyakarta", () => {
    for (const text of ["DKI Jakarta", "Jakarta", "dki"]) expect(findRegion(PROVINCE_NAMES, text, "province")).toBe("Daerah Khusus Ibukota Jakarta")
    for (const text of ["DIY", "D.I. Yogyakarta", "Yogyakarta"]) expect(findRegion(PROVINCE_NAMES, text, "province")).toBe("Daerah Istimewa Yogyakarta")
  })

  it("nama rancu, salah tingkat, dan yang tidak ada tidak dicocokkan", () => {
    const jabar = citiesOf("Jawa Barat")
    expect(findRegion(jabar, "Bandung", "city")).toBeNull()
    expect(findRegion(jabar, "Kota Bandung", "city")).toBe("Kota Bandung")
    expect(findRegion(citiesOf("Bali"), "Kota Badung", "city")).toBeNull()
    expect(findRegion(PROVINCE_NAMES, "Bali Selatan", "province")).toBeNull()
    expect(findRegion(PROVINCE_NAMES, "", "province")).toBeNull()
  })
})

describe("filterRegions", () => {
  it('"B" memunculkan provinsi berawalan B lebih dulu, tanpa Jambi', () => {
    const result = filterRegions(PROVINCE_NAMES, "B", "province")
    expect(result.slice(0, 3)).toEqual(["Bali", "Banten", "Bengkulu"])
    expect(result).toContain("Jawa Barat")
    expect(result).not.toContain("Jambi")
  })

  it("sebutan tingkat tidak mengalahkan nama, dan alias ikut dicari", () => {
    expect(filterRegions(citiesOf("Bali"), "ba", "city")).toEqual(["Kabupaten Badung", "Kabupaten Bangli"])
    expect(filterRegions(PROVINCE_NAMES, "dki", "province")).toEqual(["Daerah Khusus Ibukota Jakarta"])
    expect(filterRegions(PROVINCE_NAMES, "diy", "province")).toEqual(["Daerah Istimewa Yogyakarta"])
  })

  it("ketikan kosong menampilkan semuanya, yang tidak cocok kosong", () => {
    expect(filterRegions(PROVINCE_NAMES, " ", "province")).toHaveLength(38)
    expect(filterRegions(PROVINCE_NAMES, "xyz", "province")).toEqual([])
  })
})
