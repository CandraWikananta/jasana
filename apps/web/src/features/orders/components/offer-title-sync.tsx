"use client"

import { useEffect, useState } from "react"
import { getCapabilities } from "@/features/auth/capabilities"
import { useMe } from "@/features/auth/queries"
import { useRealtimeStatus } from "@/lib/socket"
import { openOfferCount, stripOfferPrefix, withOfferPrefix } from "../offer-title"
import { useWorkerOffers } from "@/features/workers/queries"
import { useProviderPendingOrders } from "../queries"

/** PRD Frontend 8 dan Matriks 5: tawaran diambil ulang tiap 10 detik selama socket terputus. */
const OFFER_POLL_MS = 10_000

/**
 * Judul tab "(n) Tawaran baru" di seluruh area usaha atau pekerja (PRD Frontend 5.6, usulan D309). Dipasang
 * di layout area, jadi tetap terlihat saat membuka halaman lain di area itu atau tab browser lain.
 * Sumbernya query yang sama dengan dashboard usaha atau beranda pekerja (usulan D307), jadi tidak ada
 * permintaan tambahan. Efeknya berhenti dan judul dipulihkan saat area ditinggal (Cache Components
 * menyembunyikan layout, efek dibersihkan).
 */
export function OfferTitleSync({ source = "provider" }: { source?: "provider" | "worker" }) {
  const { data: me } = useMe()
  const caps = getCapabilities(me)
  const enabled = source === "provider" ? caps.isVerifiedProvider : caps.isWorker
  const realtime = useRealtimeStatus()
  const refetchInterval = realtime === "disconnected" ? OFFER_POLL_MS : false
  const pending = useProviderPendingOrders({ enabled: enabled && source === "provider", refetchInterval })
  const offers = useWorkerOffers({ enabled: enabled && source === "worker", refetchInterval })
  const orders = source === "provider" ? pending.data?.pages.flatMap((page) => page.data) : offers.data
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
