"use client"

import { ListChecks, MapPin, Navigation, Timer } from "lucide-react"
import Link from "next/link"
import { useEffect, useRef } from "react"
import { Countdown } from "@/components/shared/countdown"
import { LINK_CLASS } from "@/components/shared/link-class"
import { ModeBadge } from "@/components/shared/mode-badge"
import { Button } from "@/components/ui/button"
import { formatDurasi, formatJarak } from "@/lib/format"
import type { Me } from "@/types/api/auth"
import type { OrderDetail } from "@/types/api/order"
import { ORDER_ACTION_ICON } from "../order-action-icons"
import { getOrderActions, getViewer, type OrderAction } from "../order-actions"
import { isOfferedTo } from "../order-candidates"
import { useOrderOffers } from "../queries"
import { useOrderNow } from "../use-order-now"
import { useActionRunner } from "./order-action-bar"
import { useOwnerActions } from "./use-owner-actions"

/**
 * OfferCard DS 1.3b dan 6.2 untuk dashboard usaha (W5a). Kartu putih biasa: "Tawaran baru", ModeBadge
 * Sekarang, judul, hitung mundur dari `response_deadline_at`, ringkasan, lalu tombol dari getOrderActions
 * (aturan web 3): Terima varian `now` (DS 6.2) dan Tolak outline, ditambah Ambil kalau pemilik juga
 * ditawari (usulan D308). Saat waktu habis tombol nonaktif dengan alasannya, dan fokus yang ada di tombol
 * dipindah ke teks status (D248).
 */
export function OfferCard({ order, me }: { order: OrderDetail; me: Me }) {
  const now = useOrderNow(order)
  const offers = useOrderOffers(order.id, me.worker !== null)
  const viewer = getViewer(order, me, { offered: isOfferedTo(offers.data, me.worker?.id) })
  const actions = getOrderActions(order, viewer, now)
  const { handlers, dialog } = useOwnerActions(order, me)
  const { running, press, confirmDialog } = useActionRunner(async (action) => {
    const handler = handlers[action.id as keyof typeof handlers]
    return handler ? handler() : undefined
  })

  return (
    <OfferCardView order={order} now={now} actions={actions} running={running} onPress={press} href={`/usaha/pesanan/${order.id}`}>
      {confirmDialog}
      {dialog}
    </OfferCardView>
  )
}

/**
 * Isi kartu tawaran tanpa sumber aksi, dipakai pemilik (OfferCard) dan pekerja (WorkerOfferCard, W5b).
 * Tombol hanya dari `actions` hasil getOrderActions (aturan web 3). `distanceMeters` hanya untuk pekerja,
 * dan null berarti tidak ditampilkan sama sekali (usulan D316).
 */
export function OfferCardView({
  order,
  now,
  actions,
  running,
  onPress,
  href,
  distanceMeters = null,
  children,
}: {
  order: OrderDetail
  now: Date
  actions: OrderAction[]
  running: string | null
  onPress: (action: OrderAction) => void
  href: string
  distanceMeters?: number | null
  children?: React.ReactNode
}) {

  // Dari kolom server (aturan web 6). Tolak tetap ditawarkan getOrderActions setelah batas (Matriks 2.1
  // hanya menonaktifkan Terima, Ambil, dan Lewati), jadi "habis" tidak sama dengan "semua tombol nonaktif".
  const expired = order.response_deadline_at !== null && now.getTime() >= new Date(order.response_deadline_at).getTime()
  const statusRef = useRef<HTMLParagraphElement>(null)
  // Fokus di salah satu tombol aksi? Dicatat lewat focus dan blur, karena tombol yang dinonaktifkan
  // kehilangan fokusnya ke body tanpa sempat diperiksa.
  const hadFocus = useRef(false)
  useEffect(() => {
    if (expired && hadFocus.current) statusRef.current?.focus()
  }, [expired])

  const options = order.price?.options.map((o) => (o.option_value ? `${o.label}: ${o.option_value}` : o.label)) ?? []
  const titleId = `tawaran-${order.id}`

  return (
    <article aria-labelledby={titleId} className="card-lift flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold text-muted-foreground">Tawaran baru</p>
        <ModeBadge mode="AVAILABLE_NOW" />
      </div>
      <div className="flex flex-col gap-2">
        <h3 id={titleId} className="text-h3 font-semibold break-words">
          <Link
            href={href}
            className="rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >
            {order.listing.title}
          </Link>
        </h3>
        {order.response_deadline_at && (
          <Countdown until={order.response_deadline_at} label="Sisa waktu respons" expiredText="Waktu respons habis" className="text-muted-foreground" />
        )}
        <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
          <li className="flex items-start gap-2">
            <MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0 break-words">{order.service.address}</span>
          </li>
          {distanceMeters !== null && (
            <li className="flex items-center gap-2">
              <Navigation aria-hidden className="size-4 shrink-0" />
              {/* Garis lurus dari posisimu, hanya panduan (aturan web 11); rute sebenarnya lebih jauh. */}
              <span>Sekitar {formatJarak(distanceMeters)} dari posisimu</span>
            </li>
          )}
          {order.duration_minutes !== null && (
            <li className="flex items-center gap-2">
              <Timer aria-hidden className="size-4 shrink-0" />
              Perkiraan {formatDurasi(order.duration_minutes)}
            </li>
          )}
          {options.length > 0 && (
            <li className="flex items-start gap-2">
              <ListChecks aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0 break-words">{options.join(", ")}</span>
            </li>
          )}
        </ul>
      </div>

      <div
        onFocus={() => {
          if (!expired) hadFocus.current = true
        }}
        onBlur={(event) => {
          // Pindah antar tombol di kartu yang sama tetap dihitung fokus di aksi.
          if (!expired && !event.currentTarget.contains(event.relatedTarget)) hadFocus.current = false
        }}
      >
        <div className="flex flex-wrap gap-2">
          {actions.map((action) => (
            <CardButton key={action.id} action={action} running={running} onPress={onPress} />
          ))}
        </div>
        {expired && (
          <p ref={statusRef} tabIndex={-1} className="mt-2 text-sm font-medium text-muted-foreground outline-none">
            Menunggu sistem memperbarui status
          </p>
        )}
      </div>
      <Link href={href} className={`${LINK_CLASS} inline-flex min-h-12 items-center self-start text-sm`}>
        Lihat detail pesanan
      </Link>
      {children}
    </article>
  )
}

function CardButton({ action, running, onPress }: { action: OrderAction; running: string | null; onPress: (a: OrderAction) => void }) {
  // DS 6.2: aksi menerima di kartu tawaran selalu varian now; sisanya outline.
  const emphasized = action.variant === "now" || action.variant === "primary"
  const busy = running === action.id && !action.needsConfirm
  return (
    <Button
      variant={emphasized ? "now" : "outline"}
      size="lg"
      // Nonaktif dengan alasan: satu baris penuh supaya alasannya terbaca utuh di kartu sempit.
      className={emphasized ? (action.enabled ? "min-w-0 flex-1" : "min-w-0 basis-full") : "min-w-0"}
      // Tombol nonaktif berlabel alasan (DS 6.4) tanpa ikon aksi, supaya tidak tampak bisa ditekan.
      icon={action.enabled ? ORDER_ACTION_ICON[action.id] : undefined}
      disabled={!action.enabled || (running !== null && running !== action.id)}
      loading={busy}
      onClick={() => onPress(action)}
    >
      {/* DS 6.4: tombol now yang nonaktif berlabel alasannya ("Waktu respons habis"). */}
      <span className="truncate">{busy ? action.pendingLabel : !action.enabled && action.disabledReason ? action.disabledReason : action.label}</span>
    </Button>
  )
}
