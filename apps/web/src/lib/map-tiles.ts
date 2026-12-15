/** Sumber ubin peta (usulan D426, merevisi D265). */
export interface TileSource {
  url: string
  subdomains: string
  maxZoom: number
  /** Wajib selalu terlihat di peta. */
  attribution: { label: string; href: string }[]
}

const OSM_CREDIT = { label: "© OpenStreetMap contributors", href: "https://www.openstreetmap.org/copyright" }

/**
 * CARTO light kalau key-nya terisi, selain itu OpenStreetMap. Tanpa key, CARTO tetap membalas 200 berisi gambar
 * "API KEY REQUIRED", jadi tidak terbaca sebagai galat; karena itu cadangannya dipilih di sini, bukan saat gagal.
 * `{r}` diganti Leaflet menjadi "@2x" di layar retina.
 */
export function tileSource(cartoKey: string | undefined): TileSource {
  if (!cartoKey) {
    return { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", subdomains: "", maxZoom: 19, attribution: [OSM_CREDIT] }
  }
  return {
    url: `https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(cartoKey)}`,
    subdomains: "abcd",
    maxZoom: 20,
    attribution: [OSM_CREDIT, { label: "© CARTO", href: "https://carto.com/attribution/" }],
  }
}
