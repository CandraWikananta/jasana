import { haversineMeters, type Point } from "@/lib/geo"
import type { OrderDetail } from "@/types/api/order"
import type { MyMembership } from "@/types/api/worker"

// Pengiriman lokasi pekerja selama toggle menyala (D66, PRD Frontend 5.7). Murni supaya bisa diuji.
//
// shortcut: kedua angka ini adalah `worker_location_move_threshold_meters` dan
// `worker_location_max_interval_minutes`. Backend sengaja tidak membacanya (D198, settings.service.ts)
// dan belum mengeksposnya (PRD Frontend 12.1 nomor 5), jadi nilainya terpaksa ditulis di sini, menyalahi
// aturan web 6. Usulan H191: endpoint parameter publik, lalu angka ini dibaca dari sana.
export const MOVE_THRESHOLD_M = 200
export const MAX_INTERVAL_MS = 5 * 60_000

export interface SentLocation {
  at: Point
  /** Waktu kirim, milidetik epoch. */
  sentAt: number
}

/** Kirim kalau belum pernah, pindah lebih dari ambang, atau sudah lewat interval maksimum sejak kiriman terakhir. */
export function shouldSendLocation(last: SentLocation | null, next: Point, now: number): boolean {
  if (!last) return true
  if (now - last.sentAt >= MAX_INTERVAL_MS) return true
  return haversineMeters(last.at, next) > MOVE_THRESHOLD_M
}

/**
 * Jarak tampilan ke lokasi layanan untuk OfferCard (usulan D316). Posisi watchPosition terbaru diutamakan,
 * lalu lokasi terakhir yang tersimpan di server. Kalau keduanya tidak ada, null: kartu tidak menampilkan
 * jarak sama sekali, bukan angka tebakan. Tidak pernah dikirim ke server (aturan web 11).
 */
export function offerDistance(live: Point | null, me: Pick<MyMembership, "current_latitude" | "current_longitude"> | undefined, order: OrderDetail): number | null {
  const from =
    live ?? (me && me.current_latitude !== null && me.current_longitude !== null ? { lat: me.current_latitude, lng: me.current_longitude } : null)
  if (!from) return null
  return haversineMeters(from, { lat: order.service.latitude, lng: order.service.longitude })
}
