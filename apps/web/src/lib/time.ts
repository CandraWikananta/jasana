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
