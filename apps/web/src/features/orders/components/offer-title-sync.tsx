"use client"

import { useEffect, useState } from "react"
import { getCapabilities } from "@/features/auth/capabilities"
import { useMe } from "@/features/auth/queries"
import { useRealtimeStatus } from "@/lib/socket"
import { openOfferCount, stripOfferPrefix, withOfferPrefix } from "../offer-title"
import { useProviderPendingOrders } from "../queries"

/** PRD Frontend 8 dan Matriks 5: tawaran diambil ulang tiap 10 detik selama socket terputus. */
const OFFER_POLL_MS = 10_000

/**
 * Judul tab "(n) Tawaran baru" di seluruh area usaha (PRD Frontend 5.6, usulan D309). Dipasang di layout
 * usaha, jadi tetap terlihat saat pemilik membuka halaman usaha lain atau tab browser lain. Sumbernya
 * query daftar Baru yang sama dengan dashboard (usulan D307). Efeknya berhenti dan judul dipulihkan saat
 * area ditinggal (Cache Components menyembunyikan layout, efek dibersihkan).
 */
export function OfferTitleSync() {
  const { data: me } = useMe()
  const enabled = getCapabilities(me).isVerifiedProvider
  const realtime = useRealtimeStatus()
  const pending = useProviderPendingOrders({ enabled, refetchInterval: realtime === "disconnected" ? OFFER_POLL_MS : false })
  const orders = pending.data?.pages.flatMap((page) => page.data)
  const [now, setNow] = useState(() => new Date())

  // Hitung ulang tepat saat batas respons tawaran terdekat lewat, bukan tiap detik.
  useEffect(() => {
    const current = Date.now()
    const next = (orders ?? [])
      .filter((o) => o.booking_mode === "AVAILABLE_NOW" && o.status === "PENDING_ACCEPTANCE" && o.response_deadline_at)
      .map((o) => new Date(o.response_deadline_at!).getTime())
      .filter((t) => t > current)
      .sort((a, b) => a - b)[0]
    if (next === undefined) return
    const timer = setTimeout(() => setNow(new Date()), next - current + 50)
    return () => clearTimeout(timer)
  }, [orders, now])

  const count = enabled && orders ? openOfferCount(orders, now) : 0

  useEffect(() => {
    const apply = () => {
      const next = withOfferPrefix(document.title, count)
      if (next !== document.title) document.title = next
    }
    apply()
    // Next mengganti <title> saat pindah halaman; awalan dipasang lagi begitu judul baru masuk.
    const observer = new MutationObserver(apply)
    observer.observe(document.head, { childList: true, subtree: true, characterData: true })
    return () => {
      observer.disconnect()
      document.title = stripOfferPrefix(document.title)
    }
  }, [count])

  return (
    <p className="sr-only" role="status" aria-atomic="true">
      {count > 0 ? `${count} tawaran baru menunggu respons` : ""}
    </p>
  )
}
