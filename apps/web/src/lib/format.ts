// Design System Bagian 8. Uang dari API sudah integer rupiah: jangan dibagi atau dikali 100.

const ribuan = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 })
const satuDesimal = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const satuDesimalMaks = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 })

/** `Rp150.000`, `-Rp50.000`. Tanpa spasi tak terputus yang disisipkan format currency Intl. */
export function formatRupiah(amount: number): string {
  return `${amount < 0 ? "-" : ""}Rp${ribuan.format(Math.abs(amount))}`
}

/** Bilangan bulat dengan pemisah ribuan: `2.000`. */
export const formatAngka = (value: number): string => ribuan.format(value)

/** Delta opsi: `+Rp25.000`, `-Rp10.000`, nol menjadi `Termasuk`. */
export function formatDelta(amount: number): string {
  if (amount === 0) return "Termasuk"
  return amount > 0 ? `+${formatRupiah(amount)}` : formatRupiah(amount)
}

/** `350 m`, `1,2 km`. */
export function formatJarak(meter: number): string {
  const m = Math.round(meter)
  return m < 1000 ? `${m} m` : `${satuDesimal.format(m / 1000)} km`
}

/** Rating rata-rata `4,8`. */
export function formatRating(value: number): string {
  return satuDesimal.format(value)
}

/** `45 menit`, `2 jam`, `1 jam 30 menit` dari menit. */
export function formatDurasi(menit: number): string {
  const jam = Math.floor(menit / 60)
  const sisa = menit % 60
  if (jam === 0) return `${sisa} menit`
  return sisa === 0 ? `${jam} jam` : `${jam} jam ${sisa} menit`
}

/** Nilai atribut SPEC untuk dibaca: daftar digabung koma, boolean Ya/Tidak, satuan di belakang. Kosong → null. */
export function formatNilaiAtribut(value: unknown, unit: string | null): string | null {
  if (value === null || value === undefined || value === "") return null
  if (Array.isArray(value)) return value.length === 0 ? null : value.map(String).join(", ")
  if (typeof value === "boolean") return value ? "Ya" : "Tidak"
  return unit ? `${String(value)} ${unit}` : String(value)
}

/** Hitung mundur DS 8: `23 jam 15 menit`, lalu `04:59` di bawah satu jam. Dari detik, tidak negatif. */
export function formatSisa(detik: number): string {
  const d = Math.max(0, Math.floor(detik))
  if (d >= 3600) {
    const jam = Math.floor(d / 3600)
    const menit = Math.floor((d % 3600) / 60)
    return menit === 0 ? `${jam} jam` : `${jam} jam ${menit} menit`
  }
  return `${String(Math.floor(d / 60)).padStart(2, "0")}:${String(d % 60).padStart(2, "0")}`
}

/** Ukuran berkas: `240 KB`, `1,2 MB`. Basis 1.024, sama dengan batas MB di backend (multer). */
export function formatUkuranBerkas(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${satuDesimal.format(bytes / (1024 * 1024))} MB`
}

const duaDesimal = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 })

/** Persen laporan admin `12,5%`, dua desimal paling banyak seperti dari server. */
export function formatPersen(value: number): string {
  return `${duaDesimal.format(value)}%`
}

/** Ukuran laporan dalam meter `12,34 m`: rata-rata jarak dan akurasi GPS check-in, tanpa dibulatkan ke km. */
export function formatMeter(value: number): string {
  return `${duaDesimal.format(value)} m`
}

/**
 * Sumbu grafik uang (usulan D415): `Rp0`, `Rp850 rb`, `Rp1,2 jt`, `Rp3 M`. Hanya untuk sumbu; tooltip, tabel, dan
 * teks tetap memakai formatRupiah penuh supaya angka yang dibaca admin tidak dibulatkan.
 */
export function formatRupiahRingkas(amount: number): string {
  const tanda = amount < 0 ? "-" : ""
  const n = Math.abs(amount)
  // Dari satuan terbesar; nilai yang dibulatkan ke 1.000 naik ke satuan berikutnya (999.950 menjadi "1 jt").
  const satuan = [
    [1_000_000_000, "M"],
    [1_000_000, "jt"],
    [1_000, "rb"],
  ] as const
  for (const [batas, label] of satuan) {
    if (Math.round((n / batas) * 10) / 10 >= 1) return `${tanda}Rp${satuDesimalMaks.format(n / batas)} ${label}`
  }
  return `${tanda}Rp${ribuan.format(n)}`
}
