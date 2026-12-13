import type { BookingMode } from "@jasana/shared"
import type { Point } from "@/lib/geo"

/** Sama dengan batas parseSearchParams di /cari, supaya URL dari beranda tidak dipotong di sana. */
const MAX_Q = 100

/**
 * Usulan D409: URL /cari dari kartu pencarian beranda. Sekarang mengirim dua parameter: `booking_mode`
 * menyaring jasa yang mendukung mode Sekarang, `available_now` mensyaratkan pekerja terpetakan yang sedang
 * siap (D45), sesuai teks petunjuk "pekerjanya siap berangkat sekarang". Lokasi enam desimal, sama dengan /cari.
 */
export function buildSearchHref({ q, mode, point }: { q: string; mode: BookingMode; point: Point | null }): string {
  const params = new URLSearchParams()
  const keyword = q.trim().slice(0, MAX_Q)
  if (keyword) params.set("q", keyword)
  params.set("booking_mode", mode)
  if (mode === "AVAILABLE_NOW") params.set("available_now", "true")
  if (point) {
    params.set("lat", point.lat.toFixed(6))
    params.set("lng", point.lng.toFixed(6))
  }
  return `/cari?${params}`
}
