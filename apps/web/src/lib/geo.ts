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

/**
 * Lokasi perangkat sekali baca. Ditolak, kehabisan waktu, atau tidak didukung: promise ditolak.
 * `accuracy` dalam meter dari browser, untuk `location_accuracy_m` pesanan.
 */
export function getCurrentPoint(): Promise<Point & { accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("geolocation"))
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy }),
      reject,
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  })
}
