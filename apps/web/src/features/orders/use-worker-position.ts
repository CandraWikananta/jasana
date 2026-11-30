"use client"

import { useEffect, useState } from "react"
import { onSocketEvent } from "@/lib/socket"

/**
 * Posisi penanggung jawab dari `order:location_update` (D112, hanya relay) untuk client dan pemilik (usulan
 * D326). Dibuang di luar ON_THE_WAY (Matriks 3.5). Butuh room order yang sudah di-join halaman pemanggil.
 */
export function useWorkerPosition(orderId: string, enabled: boolean) {
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null)
  useEffect(() => {
    if (!enabled) return
    return onSocketEvent("order:location_update", (payload) => {
      if (payload.order_id === orderId) setPosition({ lat: payload.latitude, lng: payload.longitude })
    })
  }, [orderId, enabled])
  return enabled ? position : null
}
