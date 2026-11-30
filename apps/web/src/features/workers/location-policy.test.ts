import { describe, expect, it } from "vitest"
import { makeOrder } from "@/features/orders/order-actions.fixtures"
import { haversineMeters } from "@/lib/geo"
import { MAX_INTERVAL_MS, MOVE_THRESHOLD_M, offerDistance, shouldSendLocation, TRIP_POLICY } from "./location-policy"

const RENON = { lat: -8.6705, lng: 115.2346 }
/** Satu derajat lintang sekitar 111.195 m. */
const north = (meters: number) => ({ lat: RENON.lat + meters / 111_195, lng: RENON.lng })
const T0 = 1_800_000_000_000

describe("shouldSendLocation, kebijakan perjalanan (usulan D325)", () => {
  const last = { at: RENON, sentAt: T0 }
  it("kiriman pertama langsung, lalu 30 m atau 30 detik", () => {
    expect(shouldSendLocation(null, RENON, T0, TRIP_POLICY)).toBe(true)
    expect(shouldSendLocation(last, north(25), T0 + 1000, TRIP_POLICY)).toBe(false)
    expect(shouldSendLocation(last, north(35), T0 + 1000, TRIP_POLICY)).toBe(true)
    expect(shouldSendLocation(last, RENON, T0 + 29_999, TRIP_POLICY)).toBe(false)
    expect(shouldSendLocation(last, RENON, T0 + 30_000, TRIP_POLICY)).toBe(true)
  })
})

describe("shouldSendLocation (D66)", () => {
  const last = { at: RENON, sentAt: T0 }

  it("kiriman pertama selalu dikirim", () => {
    expect(shouldSendLocation(null, RENON, T0)).toBe(true)
  })

  it("pindah di bawah ambang tidak dikirim, di atas ambang dikirim", () => {
    expect(shouldSendLocation(last, north(MOVE_THRESHOLD_M - 1), T0 + 1000)).toBe(false)
    expect(shouldSendLocation(last, north(MOVE_THRESHOLD_M + 1), T0 + 1000)).toBe(true)
  })

  it("diam di tempat tetap dikirim setelah interval maksimum, tidak sebelumnya", () => {
    expect(shouldSendLocation(last, RENON, T0 + MAX_INTERVAL_MS - 1)).toBe(false)
    expect(shouldSendLocation(last, RENON, T0 + MAX_INTERVAL_MS)).toBe(true)
  })
})

describe("offerDistance (usulan D316)", () => {
  const order = makeOrder({ service: { ...makeOrder().service, latitude: north(1500).lat, longitude: RENON.lng } })
  const stored = { current_latitude: RENON.lat, current_longitude: RENON.lng }

  it("posisi watchPosition diutamakan di atas lokasi tersimpan", () => {
    expect(offerDistance(north(1000), stored, order)).toBeCloseTo(500, -1)
  })

  it("tanpa posisi langsung memakai lokasi terakhir dari /workers/me", () => {
    expect(offerDistance(null, stored, order)).toBeCloseTo(1500, -1)
  })

  it("tanpa keduanya tidak ada jarak sama sekali, bukan angka tebakan", () => {
    expect(offerDistance(null, { current_latitude: null, current_longitude: null }, order)).toBeNull()
    expect(offerDistance(null, undefined, order)).toBeNull()
  })
})

describe("haversineMeters", () => {
  it("jarak nol untuk titik yang sama dan sekitar 1 km untuk 1 km ke utara", () => {
    expect(haversineMeters(RENON, RENON)).toBe(0)
    expect(haversineMeters(RENON, north(1000))).toBeCloseTo(1000, 0)
  })
})
