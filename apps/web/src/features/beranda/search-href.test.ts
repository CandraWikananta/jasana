import { describe, expect, it } from "vitest"
import { parseSearchParams } from "@/features/listings/search-params"
import { buildSearchHref } from "./search-href"

const query = (href: string) => new URL(href, "http://x").searchParams

describe("buildSearchHref (usulan D409)", () => {
  it("Sekarang: booking_mode dan available_now", () => {
    expect(buildSearchHref({ q: "servis ac", mode: "AVAILABLE_NOW", point: null })).toBe(
      "/cari?q=servis+ac&booking_mode=AVAILABLE_NOW&available_now=true",
    )
  })

  it("Terjadwal: booking_mode saja", () => {
    expect(buildSearchHref({ q: "rias", mode: "SCHEDULED", point: null })).toBe("/cari?q=rias&booking_mode=SCHEDULED")
  })

  it("kata kunci dirapikan, kosong dibuang, paling panjang 100", () => {
    expect(buildSearchHref({ q: "   ", mode: "SCHEDULED", point: null })).toBe("/cari?booking_mode=SCHEDULED")
    expect(query(buildSearchHref({ q: "  foto  ", mode: "SCHEDULED", point: null })).get("q")).toBe("foto")
    expect(query(buildSearchHref({ q: "a".repeat(150), mode: "SCHEDULED", point: null })).get("q")).toHaveLength(100)
  })

  it("lokasi enam desimal dan berpasangan", () => {
    const sp = query(buildSearchHref({ q: "", mode: "AVAILABLE_NOW", point: { lat: -8.670458123, lng: 115.2126299 } }))
    expect(sp.get("lat")).toBe("-8.670458")
    expect(sp.get("lng")).toBe("115.212630")
  })

  it("hasilnya dibaca /cari apa adanya", () => {
    const href = buildSearchHref({ q: "AC", mode: "AVAILABLE_NOW", point: { lat: -8.65, lng: 115.22 } })
    expect(parseSearchParams(query(href))).toMatchObject({
      q: "AC",
      booking_mode: "AVAILABLE_NOW",
      available_now: true,
      lat: -8.65,
      lng: 115.22,
    })
  })
})
