"use client"

import { useEffect, useState } from "react"
import type { OrderDetail } from "@/types/api/order"
import { msToNextBoundary } from "./order-timing"

/** setTimeout dibatasi 2^31-1 ms; batas yang lebih jauh dijadwalkan ulang bertahap. */
const MAX_DELAY = 2_147_483_647

/**
 * `now` untuk getOrderActions dan banner, diperbarui tepat di batas waktu order berikutnya (usulan
 * D285), bukan tiap detik, supaya peta dan daftar tidak dirender ulang terus. Timer hidup di efek,
 * jadi berhenti saat halaman ditinggalkan dan dihitung ulang saat dibuka lagi.
 */
export function useOrderNow(order: OrderDetail | undefined): Date {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    if (!order) return
    let timer: ReturnType<typeof setTimeout>
    const schedule = (delay: number) => {
      timer = setTimeout(() => {
        const current = new Date()
        setNow(current)
        const next = msToNextBoundary(order, current)
        if (next !== null) schedule(Math.min(next, MAX_DELAY))
      }, delay)
    }
    // Jalan pertama 0 ms: menyegarkan `now` saat halaman yang disimpan Cache Components dibuka lagi.
    schedule(0)
    return () => clearTimeout(timer)
  }, [order])

  return now
}
