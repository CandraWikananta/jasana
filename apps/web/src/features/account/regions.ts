import PROVINCES from "./provinces.json"

// Wilayah Indonesia untuk isian alamat (usulan D427). Nilainya tetap teks di kolom province, city, dan district;
// berkas ini hanya mencocokkan teks itu dengan daftar statis dari scripts/build-wilayah.mjs.

export type RegionLevel = "province" | "city" | "district"

/** Isi public/wilayah/<kode>.json: kabupaten atau kota ke daftar kecamatannya. */
export type ProvinceRegions = Record<string, string[]>

export const PROVINCE_NAMES: readonly string[] = PROVINCES.map((p) => p.name)

export function provinceCode(name: string): string | null {
  return PROVINCES.find((p) => p.name === name)?.code ?? null
}

export async function fetchProvinceRegions(code: string): Promise<ProvinceRegions> {
  const response = await fetch(`/wilayah/${code}.json`)
  if (!response.ok) throw new Error(`wilayah ${code}: ${response.status}`)
  return (await response.json()) as ProvinceRegions
}

const JAKARTA = "Daerah Khusus Ibukota Jakarta"
const YOGYAKARTA = "Daerah Istimewa Yogyakarta"
/** Sebutan sehari-hari yang tidak terbaca dari nama resminya. */
const PROVINCE_ALIAS: Record<string, string> = {
  dki: JAKARTA,
  "dki jakarta": JAKARTA,
  jakarta: JAKARTA,
  diy: YOGYAKARTA,
  "di yogyakarta": YOGYAKARTA,
  "d i yogyakarta": YOGYAKARTA,
  yogyakarta: YOGYAKARTA,
}

const PREFIX: Record<RegionLevel, RegExp> = {
  province: /^(?:provinsi|prov) /,
  city: /^(?:kabupaten|kota)(?: administrasi)? /,
  district: /^(?:kecamatan|kec) /,
}

/** "Kab. Badung" dan "KABUPATEN  BADUNG" menjadi bentuk yang sama. */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^kab /, "kabupaten ")
}

/** Nama tanpa sebutan tingkatnya: "kabupaten badung" menjadi "badung". */
const bare = (text: string, level: RegionLevel) => normalize(text).replace(PREFIX[level], "")

/**
 * Nama resmi untuk teks yang diketik atau tersimpan, atau null. Nama lengkap didahulukan; tanpa sebutan hanya
 * diterima kalau pasangannya tunggal, karena "Bandung" bisa Kabupaten atau Kota.
 */
export function findRegion(options: readonly string[], text: string, level: RegionLevel): string | null {
  const full = normalize(text)
  if (!full) return null
  const exact = options.find((name) => normalize(name) === full)
  if (exact) return exact
  if (level === "province") {
    const alias = PROVINCE_ALIAS[bare(text, level)]
    if (alias && options.includes(alias)) return alias
  }
  // Teks yang menyebut tingkatnya ("Kota Badung") tidak boleh cocok dengan tingkat lain ("Kabupaten Badung").
  if (level === "city" && PREFIX.city.test(full)) return null
  const matches = options.filter((name) => bare(name, level) === bare(text, level))
  return matches.length === 1 ? matches[0]! : null
}

/** Pilihan yang salah satu katanya berawalan ketikan; yang namanya sendiri berawalan ketikan tampil lebih dulu. */
export function filterRegions(options: readonly string[], query: string, level: RegionLevel): string[] {
  const q = normalize(query)
  if (!q) return [...options]
  const matches = options.filter((name) => ` ${normalize(name)}`.includes(` ${q}`))
  if (level === "province") {
    for (const [alias, name] of Object.entries(PROVINCE_ALIAS)) {
      if (alias.startsWith(q) && options.includes(name) && !matches.includes(name)) matches.push(name)
    }
  }
  const rank = (name: string) => (bare(name, level).startsWith(q) ? 0 : 1)
  return matches.sort((a, b) => rank(a) - rank(b))
}
