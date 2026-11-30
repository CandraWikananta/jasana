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

export interface SendPolicy {
  moveM: number
  intervalMs: number
}

/** Toggle ketersediaan, REST PATCH /workers/me/location (D66). */
export const AVAILABILITY_POLICY: SendPolicy = { moveM: MOVE_THRESHOLD_M, intervalMs: MAX_INTERVAL_MS }

/**
 * Perjalanan ON_THE_WAY, socket `order:location_update` (usulan D325). Lebih rapat dari D66 karena
 * penanda client harus terasa bergerak, dan event ini tidak menulis basis data (D112). Bukan
 * platform_settings, jadi bukan pelanggaran aturan web 6.
 */
export const TRIP_POLICY: SendPolicy = { moveM: 30, intervalMs: 30_000 }

/** Kirim kalau belum pernah, pindah lebih dari ambang, atau sudah lewat interval maksimum sejak kiriman terakhir. */
export function shouldSendLocation(last: SentLocation | null, next: Point, now: number, policy: SendPolicy = AVAILABILITY_POLICY): boolean {
  if (!last) return true
  if (now - last.sentAt >= policy.intervalMs) return true
  return haversineMeters(last.at, next) > policy.moveM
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
