// FE6: seluruh waktu tampil dalam WITA, tidak mengikuti zona perangkat. Zona eksplisit juga
// membuat hasil server dan client sama, jadi aman dari hydration mismatch.

const ZONA = "Asia/Makassar"

const tanggal = new Intl.DateTimeFormat("id-ID", {
  timeZone: ZONA,
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
})
const jam = new Intl.DateTimeFormat("id-ID", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })

// Dirakit dari bagian-bagiannya supaya tanda baca tidak bergantung versi data ICU.
function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((p) => p.type === type)?.value ?? ""
}

/** `Sel, 17 Nov 2026` */
export function formatTanggal(iso: string): string {
  const p = tanggal.formatToParts(new Date(iso))
  return `${part(p, "weekday")}, ${part(p, "day")} ${part(p, "month")} ${part(p, "year")}`
}

/** `14.00 WITA` */
export function formatJam(iso: string): string {
  const p = jam.formatToParts(new Date(iso))
  return `${part(p, "hour")}.${part(p, "minute")} WITA`
}

/** `Sel, 17 Nov 2026, 14.00 WITA` */
export function formatTanggalJam(iso: string): string {
  return `${formatTanggal(iso)}, ${formatJam(iso)}`
}

/**
 * `5 menit lalu` (DS 8): hanya untuk notifikasi dan pesan, di bawah 7 hari; setelahnya tanggal dan jam WITA.
 * Bergantung jam perangkat, jadi dirender di client saja (jebakan web 7). Waktu di masa depan karena jam
 * perangkat meleset dianggap "Baru saja".
 */
export function formatRelatif(iso: string, now: Date): string {
  const detik = Math.floor((now.getTime() - new Date(iso).getTime()) / 1000)
  if (detik < 60) return "Baru saja"
  const menit = Math.floor(detik / 60)
  if (menit < 60) return `${menit} menit lalu`
  const jam = Math.floor(menit / 60)
  if (jam < 24) return `${jam} jam lalu`
  const hari = Math.floor(jam / 24)
  if (hari < 7) return `${hari} hari lalu`
  return formatTanggalJam(iso)
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/

/**
 * Tanggal dan jam dari `<input type="date">` dan `<input type="time">` yang dipilih sebagai WITA
 * (FE6) ke ISO UTC. Offset `+08:00` ditulis eksplisit, jadi zona perangkat tidak ikut campur (CLAUDE.md
 * web jebakan 8). Isian kosong atau tidak sah (termasuk 30 Februari) → null.
 */
export function witaToIso(date: string, time: string): string | null {
  if (!ISO_DATE.test(date) || !HH_MM.test(time)) return null
  const parsed = new Date(`${date}T${time}:00+08:00`)
  if (Number.isNaN(parsed.getTime())) return null
  // Date menggulirkan 2026-02-30 ke 2 Maret; tanggal WITA hasilnya harus sama dengan isian.
  return tanggalWita(parsed) === date ? parsed.toISOString() : null
}

/** `2026-11-17`: tanggal kalender WITA dari sebuah waktu, untuk atribut `min` input tanggal. */
export function tanggalWita(at: Date): string {
  return new Date(at.getTime() + 8 * 60 * 60_000).toISOString().slice(0, 10)
}

export interface PilihanJadwal {
  /** `YYYY-MM-DD` atau `HH:mm`, bentuk yang sama dengan input tanggal dan jam bawaan, untuk witaToIso. */
  value: string
  label: string
}

const tambahHari = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/**
 * Usulan D392 (H165): pilihan tanggal kunjungan berbahasa Indonesia, `hari` hari mulai `today` (WITA), supaya
 * tidak bergantung bahasa browser seperti input tanggal bawaan. Batas jumlah hari hanya batas tampilan;
 * server tidak membatasi jadwal maksimum.
 */
export function pilihanTanggal(today: string, hari: number): PilihanJadwal[] {
  return Array.from({ length: hari }, (_, i) => {
    const value = tambahHari(today, i)
    // Siang WITA, supaya tanggal kalendernya tidak bergeser oleh zona.
    const label = formatTanggal(`${value}T12:00:00+08:00`)
    return { value, label: i === 0 ? `${label} (hari ini)` : i === 1 ? `${label} (besok)` : label }
  })
}

/** Jam 24 jam per `langkahMenit` (bawaan 15, sama dengan step input jam sebelumnya): `10:15` berlabel `10.15`. */
export function pilihanJam(langkahMenit = 15): PilihanJadwal[] {
  return Array.from({ length: Math.floor((24 * 60) / langkahMenit) }, (_, i) => {
    const menit = i * langkahMenit
    const hh = String(Math.floor(menit / 60)).padStart(2, "0")
    const mm = String(menit % 60).padStart(2, "0")
    return { value: `${hh}:${mm}`, label: `${hh}.${mm}` }
  })
}

const NAMA_BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
]
const KUNCI_BULAN = /^(\d{4})-(0[1-9]|1[0-2])$/

/** Satu bulan kalender WITA untuk periode laporan admin (D180): `from` dan `to` inklusif, `YYYY-MM-DD`. */
export interface BulanWita {
  /** `2026-12`, nilai `?bulan=` di URL. */
  kunci: string
  from: string
  to: string
  /** `Desember 2026` */
  label: string
}

/** `2026-12` → Desember 2026 beserta hari pertama dan terakhirnya. Kunci tidak sah → null. */
export function dariKunciBulan(kunci: string): BulanWita | null {
  const match = KUNCI_BULAN.exec(kunci)
  if (!match) return null
  const tahun = Number(match[1])
  const bulan = Number(match[2])
  // Hari ke-0 bulan berikutnya = hari terakhir bulan ini, termasuk 29 Februari tahun kabisat.
  const hariTerakhir = new Date(Date.UTC(tahun, bulan, 0)).getUTCDate()
  return { kunci, from: `${kunci}-01`, to: `${kunci}-${String(hariTerakhir).padStart(2, "0")}`, label: `${NAMA_BULAN[bulan - 1]} ${tahun}` }
}

/**
 * Bulan kalender WITA yang memuat `at`, mundur `mundur` bulan. Bulan dibaca dari tanggal WITA, bukan
 * tanggal UTC atau zona perangkat: 30 Nov 16.00 UTC sudah 1 Desember WITA.
 */
export function bulanWita(at: Date, mundur = 0): BulanWita {
  const hari = tanggalWita(at)
  const indeks = Number(hari.slice(0, 4)) * 12 + Number(hari.slice(5, 7)) - 1 - mundur
  const tahun = Math.floor(indeks / 12)
  const bulan = (indeks % 12) + 1
  return dariKunciBulan(`${tahun}-${String(bulan).padStart(2, "0")}`)!
}

/** Pilihan periode laporan: bulan berjalan lalu `jumlah - 1` bulan sebelumnya, terbaru dulu. */
export function pilihanBulanWita(now: Date, jumlah = 12): BulanWita[] {
  return Array.from({ length: jumlah }, (_, i) => bulanWita(now, i))
}

/** `Sel, 17 Nov 2026` dari tanggal kalender `YYYY-MM-DD` (WITA) tanpa jam, untuk baris laporan. */
export function formatTanggalKalender(tanggal: string): string {
  return formatTanggal(`${tanggal}T00:00:00+08:00`)
}

const tanggalPendek = new Intl.DateTimeFormat("id-ID", { timeZone: ZONA, day: "numeric", month: "short" })

/** `5 Des` dari tanggal kalender `YYYY-MM-DD` (WITA), untuk sumbu grafik laporan (usulan D415). */
export function formatTanggalPendek(tanggal: string): string {
  const parts = tanggalPendek.formatToParts(new Date(`${tanggal}T00:00:00+08:00`))
  return `${part(parts, "day")} ${part(parts, "month")}`
}
