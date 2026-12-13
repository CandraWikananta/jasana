export interface Point {
  lat: number
  lng: number
}

/** Di bawah zoom ini satu piksel sudah lebih dari 2 meter, jadi titiknya terlalu kasar untuk check-in pekerja. */
export const MIN_PIN_ZOOM = 16

const round = (degrees: number) => Number(degrees.toFixed(6))
/** Sekitar setengah meter. */
const SAME_SPOT = 5e-6

/**
 * Titik pin setelah peta berhenti bergerak. Memperbesar atau memperkecil saja tidak mengubah titik;
 * menggeser saat peta belum cukup dekat membatalkannya, karena pin sudah tidak di tempat semula.
 */
export function pickPoint(center: Point, zoom: number, current: Point | null): Point | null {
  if (current && samePoint(center, current)) return current
  return zoom >= MIN_PIN_ZOOM ? { lat: round(center.lat), lng: round(center.lng) } : null
}

/** Dua titik berjarak di bawah setengah meter dianggap sama. */
export function samePoint(a: Point, b: Point): boolean {
  return Math.abs(a.lat - b.lat) < SAME_SPOT && Math.abs(a.lng - b.lng) < SAME_SPOT
}

const EARTH_RADIUS_M = 6_371_000
const rad = (degrees: number) => (degrees * Math.PI) / 180

/**
 * Jarak garis lurus dalam meter. HANYA untuk tampilan dan ambang kirim lokasi (D66): jarak yang
 * menentukan apa pun selalu dihitung server (aturan 9 root, aturan web 11), dan tidak pernah dikirim.
 */
export function haversineMeters(a: Point, b: Point): number {
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

const PRECISE: PositionOptions = { enableHighAccuracy: true, timeout: 10_000 }

/**
 * Lokasi perangkat sekali baca. Ditolak, kehabisan waktu, atau tidak didukung: promise ditolak.
 * `accuracy` dalam meter dari browser, untuk `location_accuracy_m` pesanan. Bawaannya presisi tinggi
 * (titik pesanan); pencarian cukup posisi kasar yang boleh dari cache perangkat (lihat `SEARCH_POSITION`).
 */
export function getCurrentPoint(options: PositionOptions = PRECISE): Promise<Point & { accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("geolocation"))
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy }),
      reject,
      options,
    )
  })
}

/** Opsi GPS untuk pencarian (/cari dan beranda): cepat dan hemat baterai, posisi 5 menit terakhir boleh dipakai. */
export const SEARCH_POSITION: PositionOptions = { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 }

/**
 * Jenis kegagalan GPS untuk pesan ke pengguna. Hanya izin ditolak (kode 1) yang butuh langkah lain (mengizinkan
 * di pengaturan browser); posisi tidak tersedia, timeout, browser tanpa geolokasi, dan halaman non-HTTPS sama-sama
 * "belum terbaca".
 */
export function geoFailureKind(err: unknown): "ditolak" | "gagal" {
  const code = typeof err === "object" && err !== null && "code" in err ? (err as { code: unknown }).code : null
  return code === 1 ? "ditolak" : "gagal"
}
