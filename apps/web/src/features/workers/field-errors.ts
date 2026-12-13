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

/**
 * Angka terstruktur dari `details[].value` server (usulan D385, menutup H194), bukan urai teks pesan.
 * Tidak ada atau bukan angka: null, dan kalimatnya tetap benar tanpa angka.
 */
function detailNumber(err: ApiError, path: string): number | null {
  const value = err.details.find((d) => d.path === path)?.value
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

/**
 * 422 CHECKIN_OUT_OF_RADIUS (Matriks 2.4 dan 6). Jarak dan radius dari server; petunjuk akurasi hanya kalau
 * akurasi GPS lebih lebar dari radius server, jadi radius tidak pernah ditulis di frontend (aturan web 6).
 */
export function describeCheckInError(err: unknown, accuracy: number | null): FieldNotice {
  const code = err instanceof ApiError ? err.code : null
  if (code !== "CHECKIN_OUT_OF_RADIUS") return { title: getSelfWorkerErrorMessage(code), lines: [] }
  const lines: string[] = []
  const distance = detailNumber(err as ApiError, "distance_meters")
  const radius = detailNumber(err as ApiError, "radius_meters")
  if (distance !== null && radius !== null) {
    lines.push(`Jarakmu sekitar ${distance} m dari titik layanan, batasnya ${radius} m.`)
    if (accuracy !== null && accuracy > radius) {
      lines.push(`Sinyal GPS kurang akurat (±${Math.round(accuracy)} m). Coba di tempat terbuka.`)
    }
  }
  return { title: getErrorMessage(code), lines }
}

/** Usulan D407: galat lokasi dari "Saya sudah sampai" tampil sebagai toast 8 detik, dua kali toast biasa. */
export const CHECK_IN_TOAST = { id: "check-in", duration: 8000 } as const

export interface CheckInFeedback {
  via: "toast" | "banner"
  notice: FieldNotice
}

/**
 * Usulan D407: ke mana galat "Saya sudah sampai" ditampilkan. Galat sesaat yang cukup dicoba lagi (di luar radius
 * dengan jarak dan batasnya, GPS tak tersedia atau habis waktu, galat server lain) menjadi toast. Izin lokasi
 * ditolak dan browser tanpa geolokasi tetap banner, karena berisi langkah yang perlu dibaca sambil dikerjakan.
 */
export function checkInFeedback(err: unknown, accuracy: number | null): CheckInFeedback {
  if (err instanceof ApiError) return { via: "toast", notice: describeCheckInError(err, accuracy) }
  const code = (err as { code?: unknown } | null)?.code
  return { via: code === 2 || code === 3 ? "toast" : "banner", notice: describeGeoError(err) }
}

/** 422 dan 429 dari POST /verify (Matriks 2.7). DS 9.2: "Kode salah. Sisa 3 percobaan." */
export function describeVerifyError(err: unknown): string {
  const code = err instanceof ApiError ? err.code : null
  if (code === "VERIFICATION_CODE_INVALID") {
    const left = detailNumber(err as ApiError, "attempts_left")
    if (left === 0) return "Kode salah. Kesempatan habis, tunggu sampai bisa dicoba lagi."
    return left !== null ? `Kode salah. Sisa ${left} percobaan.` : getErrorMessage(code)
  }
  return getSelfWorkerErrorMessage(code)
}
