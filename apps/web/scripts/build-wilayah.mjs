#!/usr/bin/env node
// Membuat data wilayah statis untuk isian alamat (usulan D427) dari db/wilayah.sql milik
// https://github.com/cahyadsn/wilayah (MIT, sesuai Kepmendagri 2025). Dijalankan manual saat datanya diperbarui:
//
//   node scripts/build-wilayah.mjs <path ke wilayah.sql>
//
// Keluaran:
//   src/features/account/provinces.json   [{ code, name }], ikut bundel formulir
//   public/wilayah/<kode provinsi>.json   { "Kabupaten Badung": ["Abiansemal", …] }, dimuat setelah provinsi dipilih

import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const source = process.argv[2]
if (!source) {
  console.error("Pemakaian: node scripts/build-wilayah.mjs <path ke wilayah.sql>")
  process.exit(1)
}

const EXPECTED = { provinces: 38, cities: 514, districts: 7285 }
/** Batas kolom district, city, dan province di user_addresses. */
const MAX_NAME = 100

// Kode: "51" provinsi, "51.03" kabupaten atau kota, "51.03.01" kecamatan, dan empat bagian untuk desa (tidak dipakai).
const rows = [...readFileSync(source, "utf8").matchAll(/\('([\d.]+)'\s*,\s*'((?:[^']|'')*)'\)/g)].map(([, code, name]) => ({
  code,
  name: name.replaceAll("''", "'").replace(/\s+/g, " ").trim(),
}))
const byName = (a, b) => a.localeCompare(b, "id")
const provinces = rows.filter((r) => r.code.length === 2)
const cities = rows.filter((r) => r.code.length === 5)
const districts = rows.filter((r) => r.code.length === 8)

const counts = { provinces: provinces.length, cities: cities.length, districts: districts.length }
for (const [level, count] of Object.entries(counts)) {
  if (count !== EXPECTED[level]) {
    console.error(`Jumlah ${level} ${count}, seharusnya ${EXPECTED[level]}. Periksa sumbernya lalu perbarui EXPECTED.`)
    process.exit(1)
  }
}
const tooLong = [...provinces, ...cities, ...districts].find((r) => r.name.length > MAX_NAME)
if (tooLong) throw new Error(`Nama lebih dari ${MAX_NAME} karakter: ${tooLong.name}`)

const target = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))
mkdirSync(target("public/wilayah"), { recursive: true })

writeFileSync(
  target("src/features/account/provinces.json"),
  `${JSON.stringify(provinces.sort((a, b) => byName(a.name, b.name)), null, 2)}\n`,
)
for (const province of provinces) {
  const children = cities
    .filter((c) => c.code.startsWith(`${province.code}.`))
    .sort((a, b) => byName(a.name, b.name))
    .map((c) => [c.name, districts.filter((d) => d.code.startsWith(`${c.code}.`)).map((d) => d.name).sort(byName)])
  writeFileSync(target(`public/wilayah/${province.code}.json`), `${JSON.stringify(Object.fromEntries(children))}\n`)
}
console.log(`Selesai: ${counts.provinces} provinsi, ${counts.cities} kabupaten/kota, ${counts.districts} kecamatan.`)
