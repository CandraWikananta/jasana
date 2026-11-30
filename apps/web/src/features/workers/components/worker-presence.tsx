"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"
import { useMe } from "@/features/auth/queries"
import { ApiError } from "@/lib/api-client"
import type { Point } from "@/lib/geo"
import { qk } from "@/lib/query-keys"
import { emitPresence } from "@/lib/socket"
import type { MyMembership } from "@/types/api/worker"
import { updateLocation } from "../api"
import { setLivePosition } from "../live-location"
import { shouldSendLocation, type SentLocation } from "../location-policy"
import { useMyMembership } from "../queries"

/** Denyut PRD Frontend 8, jauh di bawah toleransi presence server (bawaan 10 menit, D65). */
const HEARTBEAT_MS = 2 * 60_000
/** Seberapa sering interval maksimum D66 diperiksa saat posisi tidak berubah (watchPosition diam). */
const IDLE_CHECK_MS = 60_000

/**
 * Lokasi dan denyut pekerja selama toggle menyala (PRD Frontend 5.7, D66). Dipasang di layout area
 * pekerja, jadi tetap berjalan saat pindah ke Tugas atau Profil. Seluruhnya di efek: saat toggle mati,
 * atau area ditinggal (Cache Components menyembunyikan layout dan membersihkan efeknya, pola D284),
 * watchPosition dihentikan dan timer dibersihkan.
 */
export function WorkerPresence() {
  const { data: me } = useMe()
  const membership = useMyMembership(me?.worker != null)
  const on = membership.data?.is_available === true
  useLocationWatch(on)
  useHeartbeat(on)
  return null
}

function useHeartbeat(on: boolean) {
  useEffect(() => {
    if (!on) return
    emitPresence()
    const timer = setInterval(emitPresence, HEARTBEAT_MS)
    return () => clearInterval(timer)
  }, [on])
}

function useLocationWatch(on: boolean) {
  const client = useQueryClient()
  useEffect(() => {
    if (!on || !("geolocation" in navigator)) return
    // Titik awal dari server: menyalakan toggle sudah mengirim koordinat, jadi tidak dikirim ulang seketika.
    const stored = client.getQueryData<MyMembership>(qk.worker.me)
    let last: SentLocation | null =
      stored?.current_latitude != null && stored.current_longitude != null && stored.location_updated_at
        ? { at: { lat: stored.current_latitude, lng: stored.current_longitude }, sentAt: new Date(stored.location_updated_at).getTime() }
        : null
    let latest: Point | null = null
    let sending = false
    let stopped = false

    async function send(point: Point) {
      if (sending) return
      sending = true
      try {
        const next = await updateLocation(point)
        last = { at: point, sentAt: Date.now() }
        if (!stopped) client.setQueryData(qk.worker.me, next)
      } catch (err) {
        // Keanggotaan tidak lagi aktif: biarkan AreaGate dan toggle membaca keadaan terbaru.
        if (err instanceof ApiError && err.status === 403) {
          void client.invalidateQueries({ queryKey: qk.me })
          void client.invalidateQueries({ queryKey: qk.worker.me })
        }
      } finally {
        sending = false
      }
    }

    const consider = () => {
      if (latest && shouldSendLocation(last, latest, Date.now())) void send(latest)
    }
    const watchId = navigator.geolocation.watchPosition(
      ({ coords }) => {
        latest = { lat: coords.latitude, lng: coords.longitude }
        setLivePosition(latest)
        consider()
      },
      // Izin dicabut atau sinyal hilang: toggle membaca status izin sendiri (useLocationPermission).
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 30_000 },
    )
    const timer = setInterval(consider, IDLE_CHECK_MS)
    return () => {
      stopped = true
      navigator.geolocation.clearWatch(watchId)
      clearInterval(timer)
      setLivePosition(null)
    }
  }, [on, client])
}
