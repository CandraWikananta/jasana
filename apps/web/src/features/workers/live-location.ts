"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import type { Point } from "@/lib/geo"

// Posisi terakhir dari watchPosition, dibagi antara WorkerPresence (penulis, di layout pekerja) dan
// kartu tawaran (pembaca jarak, usulan D316). Hanya di memori tab: tidak pernah disimpan ke storage.

let live: Point | null = null
const listeners = new Set<() => void>()

export function setLivePosition(next: Point | null) {
  live = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useLivePosition(): Point | null {
  return useSyncExternalStore(subscribe, () => live, () => null)
}

export type LocationPermission = "granted" | "prompt" | "denied" | "unsupported" | "unknown"

const noSubscribe = () => () => {}

/**
 * Status izin lokasi browser (PRD Frontend 5.7) beserta perubahannya. Safari lama tidak punya
 * Permissions API untuk geolocation: "unknown", dan izinnya baru ketahuan saat lokasi diminta.
 */
export function useLocationPermission(): LocationPermission {
  // Kemampuan browser tidak berubah selama halaman hidup; di server dianggap ada supaya tidak ada beda render.
  const supported = useSyncExternalStore(noSubscribe, () => "geolocation" in navigator, () => true)
  const [state, setState] = useState<LocationPermission>("unknown")
  useEffect(() => {
    if (!supported || !navigator.permissions?.query) return
    let status: PermissionStatus | null = null
    let cancelled = false
    const update = () => {
      if (status) setState(status.state as LocationPermission)
    }
    navigator.permissions.query({ name: "geolocation" }).then(
      (result) => {
        if (cancelled) return
        status = result
        update()
        result.addEventListener("change", update)
      },
      () => undefined,
    )
    return () => {
      cancelled = true
      status?.removeEventListener("change", update)
    }
  }, [supported])
  return supported ? state : "unsupported"
}
