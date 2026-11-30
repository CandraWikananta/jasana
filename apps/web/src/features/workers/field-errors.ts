import { ApiError } from "@/lib/api-client"
import { getErrorMessage, getSelfWorkerErrorMessage } from "@/lib/error-messages"

// Kalimat hasil aksi lapangan penanggung jawab (Matriks 2.4 dan 2.7, usulan D324 dan D329). Murni.

export interface FieldNotice {
  title: string
  lines: string[]
}

/** PRD Frontend 5.7: izin ditolak dijelaskan cara mengizinkannya, termasuk Safari iPhone tanpa Permissions API. */
export const LOCATION_HOWTO =
  "Di iPhone: Pengaturan > Privasi & Keamanan > Layanan Lokasi > Situs Web Safari, pilih Saat Digunakan. Di Chrome: ketuk ikon di samping alamat situs, lalu izinkan Lokasi."

/** Galat Geolocation API saat menekan "Saya sudah sampai". Kode 1 = izin ditolak. */
export function describeGeoError(err: unknown): FieldNotice {
  const code = (err as { code?: unknown } | null)?.code
  if (code === 1) return { title: "Lokasimu belum terbaca. Izinkan akses lokasi lalu coba lagi.", lines: [LOCATION_HOWTO] }
  if (code === 2 || code === 3) return { title: "Lokasimu belum terbaca. Coba lagi, sebaiknya di tempat terbuka.", lines: [] }
  return { title: "Browser ini tidak bisa membaca lokasi.", lines: [] }
}

// shortcut: jarak, radius, dan sisa percobaan hanya ada di teks pesan server (H194). Kalau formatnya berubah,
// urai gagal dan kalimatnya tetap benar tanpa angka. Ganti ke `details` terstruktur begitu backend menyediakannya.
const DISTANCE = /^(\d+) m, radius (\d+) m$/
const ATTEMPTS_LEFT = /sisa (\d+) percobaan/i

/**
 * 422 CHECKIN_OUT_OF_RADIUS (Matriks 2.4 dan 6). Jarak dan radius dari server; petunjuk akurasi hanya kalau
 * akurasi GPS lebih lebar dari radius server, jadi radius tidak pernah ditulis di frontend (aturan web 6).
 */
export function describeCheckInError(err: unknown, accuracy: number | null): FieldNotice {
  const code = err instanceof ApiError ? err.code : null
  if (code !== "CHECKIN_OUT_OF_RADIUS") return { title: getSelfWorkerErrorMessage(code), lines: [] }
  const lines: string[] = []
  const match = (err as ApiError).details.find((d) => d.path === "distance_meters")?.message.match(DISTANCE)
  if (match) {
    lines.push(`Jarakmu sekitar ${match[1]} m dari titik layanan, batasnya ${match[2]} m.`)
    if (accuracy !== null && accuracy > Number(match[2])) {
      lines.push(`Sinyal GPS kurang akurat (±${Math.round(accuracy)} m). Coba di tempat terbuka.`)
    }
  }
  return { title: getErrorMessage(code), lines }
}

/** 422 dan 429 dari POST /verify (Matriks 2.7). DS 9.2: "Kode salah. Sisa 3 percobaan." */
export function describeVerifyError(err: unknown): string {
  const code = err instanceof ApiError ? err.code : null
  if (code === "VERIFICATION_CODE_INVALID") {
    const left = (err as ApiError).serverMessage?.match(ATTEMPTS_LEFT)?.[1]
    if (left === "0") return "Kode salah. Kesempatan habis, tunggu sampai bisa dicoba lagi."
    return left ? `Kode salah. Sisa ${left} percobaan.` : getErrorMessage(code)
  }
  return getSelfWorkerErrorMessage(code)
}
