import { describe, expect, it } from "vitest"
import { tileSource } from "./map-tiles"

describe("tileSource (usulan D426)", () => {
  it("tanpa key memakai OpenStreetMap, karena CARTO tanpa key hanya mengirim gambar peringatan", () => {
    for (const key of [undefined, ""]) {
      const source = tileSource(key)
      expect(source.url).toBe("https://tile.openstreetmap.org/{z}/{x}/{y}.png")
      expect(source.maxZoom).toBe(19)
      expect(source.attribution.map((a) => a.label)).toEqual(["© OpenStreetMap contributors"])
    }
  })

  it("dengan key memakai CARTO light, ubin retina, dan dua atribusi", () => {
    const source = tileSource("a b&c")
    expect(source.url).toBe("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=a%20b%26c")
    expect(source.subdomains).toBe("abcd")
    expect(source.maxZoom).toBe(20)
    expect(source.attribution.map((a) => a.label)).toEqual(["© OpenStreetMap contributors", "© CARTO"])
  })
})
