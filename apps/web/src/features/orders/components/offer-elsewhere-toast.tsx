"use client"

import { usePathname, useRouter } from "next/navigation"
import { useEffect, useRef } from "react"
import { toast } from "sonner"
import { onSocketEvent } from "@/lib/socket"
import { formatJam } from "@/lib/time"
import { isWorkerOffer, shouldToastOffer } from "../offer-toast"

const NARROW = "(max-width: 767.98px)"
const OPEN_MODAL = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]'

/**
 * Tawaran Sekarang yang masuk saat pekerja sedang di area lain (H193, usulan D374). Dipasang sekali di
 * Providers. Pathname dibaca lewat ref supaya langganan socket tidak dibuat ulang tiap pindah halaman.
 */
export function OfferElsewhereToast() {
  const pathname = usePathname()
  const router = useRouter()
  const where = useRef(pathname)
  useEffect(() => {
    where.current = pathname
  }, [pathname])

  useEffect(
    () =>
      onSocketEvent("order:offer", (payload) => {
        if (!isWorkerOffer(payload)) return
        const narrow = window.matchMedia(NARROW).matches
        const modalOpen = document.querySelector(OPEN_MODAL) !== null
        if (!shouldToastOffer(where.current, narrow, modalOpen)) return
        toast(`Tawaran baru: ${payload.listing_title}`, {
          id: `tawaran-${payload.order_id}`,
          description: `Ambil sebelum ${formatJam(payload.response_deadline_at)} di beranda pekerja.`,
          action: { label: "Lihat", onClick: () => router.push("/pekerja") },
        })
      }),
    [router],
  )
  return null
}
