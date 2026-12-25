"use client"

import type { OrderActorType } from "@jasana/shared"
import { ChevronLeft, ExternalLink } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Countdown } from "@/components/shared/countdown"
import { EscrowNote } from "@/components/shared/escrow-note"
import { LINK_CLASS, LINK_TOUCH } from "@/components/shared/link-class"
import { MapView } from "@/components/shared/map-view"
import type { MapMarker } from "@/components/shared/map/leaflet-map"
import { MoneyText } from "@/components/shared/money-text"
import { ModeBadge } from "@/components/shared/mode-badge"
import { PriceBreakdown } from "@/components/shared/price-breakdown"
import { EnumBadge, StatusBadge } from "@/components/shared/status-badge"
import { StatusBanner } from "@/components/shared/status-banner"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { REFUND_STATUS_META } from "@/lib/enum-labels"
import { formatDurasi, formatJarak } from "@/lib/format"
import { haversineMeters } from "@/lib/geo"
import { formatTanggalJam } from "@/lib/time"
import type { OrderDetail as Order } from "@/types/api/order"
import { getOrderActions, type OrderActionContext, type OrderActionId, type Viewer } from "../order-actions"
import { getOrderBanner, type OrderBannerContext } from "../order-banner"
import { earnsForProvider } from "../order-list"
import { unreadFromOtherSide, mergeMessages } from "../order-messages"
import { useOrderMessages } from "../queries"
import { OrderMessagesPanel } from "./order-messages-panel"
import { OrderActionBar, OrderActionBarSpacer } from "./order-action-bar"
import { OrderTimeline } from "./order-timeline"

// Usulan D300 (menggantikan jembatan D283): aksi tanpa handler tidak dirender. Itu hanya bisa terjadi
// untuk penampil area yang belum dibangun (usaha W4, pekerja W5), jadi di development diberi
// peringatan sekali per aksi dan penampil supaya tidak hilang diam-diam.
const warned = new Set<string>()
function warnUnhandled(id: OrderActionId, viewer: Viewer) {
  if (process.env.NODE_ENV !== "development") return
  const roles = (["isClient", "isOwner", "isAssignee", "isCrew", "isOfferRecipient", "isAdmin"] as const).filter((k) => viewer[k])
  const key = `${id}:${roles.join(",")}`
  if (warned.has(key)) return
  warned.add(key)
  console.warn(`OrderDetail: aksi "${id}" tanpa handler untuk penampil [${roles.join(", ") || "tanpa peran"}], tidak dirender.`)
}

export type OrderActionHandlers = Partial<Record<OrderActionId, () => Promise<string | void>>>

const TABS = ["pesan", "riwayat"] as const
// H172: Pesan jadi tab bawaan sejak OrderMessagesPanel ada (W3c).
const DEFAULT_TAB = "pesan"

/**
 * Detail pesanan PRD 5.4, satu komponen untuk semua area. Perbedaan per penampil hanya dari `viewer`,
 * getOrderActions, dan getOrderBanner. Pemuatan data, room order, dan handler aksi milik pembungkus
 * per area (lihat ClientOrderDetail).
 */
export function OrderDetail({
  order,
  viewer,
  self,
  meId,
  now,
  handlers,
  ctx = {},
  afterBanner,
  workerPosition,
  back,
  field = false,
}: {
  order: Order
  viewer: Viewer
  /** Id user penampil, untuk label "Kamu" di pesan. */
  meId: string
  /** Aktor penampil di riwayat, disebut "kamu". */
  self: OrderActorType | null
  now: Date
  handlers: OrderActionHandlers
  /** Data di luar OrderDto: kode verifikasi (D237) dan kembali dari halaman invoice (usulan D287). */
  ctx?: OrderActionContext & OrderBannerContext
  /** Isi tepat di bawah banner, misalnya VerificationCodeDisplay sisi client. */
  afterBanner?: React.ReactNode
  /** Dari `order:location_update`, hanya saat ON_THE_WAY (Matriks 3.5). */
  workerPosition: { lat: number; lng: number } | null
  back: { href: string; label: string }
  /**
   * Area pekerja (PRD Frontend 5.7, usulan D323 dan D444): ukuran lapangan di semua lebar (tombol lg 48 px,
   * alamat 16 px) dan Rincian tetap bertumpuk, karena kolomnya sempit. Mulai lg tetap dua kolom D282 dengan
   * aside sticky, kecuali aside kosong (pendamping tanpa harga dan aksi): satu kolom selebar max-w-3xl, bukan
   * kolom kanan yang kosong.
   */
  field?: boolean
}) {
  const actions = getOrderActions(order, viewer, now, ctx).filter((action) => {
    if (handlers[action.id]) return true
    warnUnhandled(action.id, viewer)
    return false
  })
  const banner = getOrderBanner(order, viewer, now, ctx)
  // Aside berisi Rincian harga (null untuk pendamping, D300) dan OrderActionBar (null tanpa aksi).
  const split = !field || order.price !== null || actions.length > 0

  const service: MapMarker = { kind: "service", lat: order.service.latitude, lng: order.service.longitude }
  const markers: [MapMarker, ...MapMarker[]] =
    order.status === "ON_THE_WAY" && workerPosition ? [service, { kind: "worker", ...workerPosition }] : [service]

  return (
    <>
      <div
        className={cn(
          "grid w-full gap-6",
          split && "lg:grid-cols-5 lg:items-start lg:gap-8",
          !field && "mx-auto max-w-3xl lg:max-w-none",
          !split && "max-w-3xl",
        )}
      >
        <div className={cn("flex min-w-0 flex-col gap-6", split && "lg:col-span-3")}>
          <header className="flex flex-col gap-3">
            <Button asChild variant="ghost" className="-ml-3 self-start">
              <Link href={back.href}>
                <ChevronLeft aria-hidden />
                {back.label}
              </Link>
            </Button>
            <h1 className="text-h1 font-bold text-balance break-words">{order.listing.title}</h1>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={order.status} />
              <ModeBadge mode={order.booking_mode} />
            </div>
            <p className="text-sm text-muted-foreground">
              Nomor pesanan{" "}
              <span translate="no" className="font-semibold text-foreground tabular-nums">
                {order.order_number}
              </span>
            </p>
          </header>

          {banner && (
            <StatusBanner tone={banner.tone} title={banner.title}>
              <p>{banner.body}</p>
              {banner.countdown && <Countdown until={banner.countdown.until} label={banner.countdown.label} />}
              {banner.refund && (
                <p className="flex flex-wrap items-center gap-2">
                  <span>
                    Pengembalian dana <MoneyText amount={banner.refund.amount} className="font-semibold text-foreground" />
                  </span>
                  <EnumBadge meta={REFUND_STATUS_META[banner.refund.status]} />
                </p>
              )}
              {banner.waiting && <p className="font-medium">Menunggu sistem memperbarui status</p>}
              {banner.escrow && <EscrowNote className="text-current" />}
              {banner.link && (
                <Link href={banner.link.href} className={cn(LINK_CLASS, LINK_TOUCH)}>
                  {banner.link.label}
                </Link>
              )}
            </StatusBanner>
          )}

          {afterBanner}

          <section aria-labelledby="judul-rincian" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 md:p-5">
            <h2 id="judul-rincian" className="text-h3 font-semibold">
              Rincian
            </h2>
            <div className={field ? "grid gap-5" : "grid gap-5 md:grid-cols-2"}>
              <dl className="flex flex-col gap-3 text-sm">
                <Row term="Jasa">
                  {/* Judul jasa sudah di h1; baris ini hanya jalan ke halamannya. */}
                  <Link href={`/listing/${order.listing.id}`} className={cn(LINK_CLASS, LINK_TOUCH)}>
                    Lihat halaman jasa
                  </Link>
                </Row>
                {/* Pemilik dan pekerja melihat usahanya sendiri, jadi barisnya diganti nama pelanggan (H187). */}
                {viewer.isOwner || fieldViewer(viewer) ? (
                  <Row term="Pelanggan">{order.client_name}</Row>
                ) : (
                  order.provider.business_name && <Row term="Penyedia">{order.provider.business_name}</Row>
                )}
                <Row term="Jadwal">
                  {order.scheduled_at ? formatTanggalJam(order.scheduled_at) : `Sekarang, dipesan ${formatTanggalJam(order.created_at)}`}
                </Row>
                {order.duration_minutes !== null && <Row term="Lama pengerjaan">{formatDurasi(order.duration_minutes)}</Row>}
                <Row term="Penanggung jawab">{order.assigned_worker?.name ?? "Belum ditentukan"}</Row>
                {/* D69: pendamping tidak pernah ditampilkan ke client. Pemilik, penanggung jawab, dan pendamping
                    melihat susunan kru di mode Terjadwal (D300). */}
                {(viewer.isOwner || viewer.isAssignee || viewer.isCrew) && order.booking_mode === "SCHEDULED" && (
                  <Row term="Pendamping">{order.crew.length > 0 ? order.crew.map((c) => c.display_name).join(", ") : "Tidak ada"}</Row>
                )}
                <Row term="Alamat">
                  {/* PRD Frontend 5.7: alamat dan catatan lokasi berhuruf besar di area pekerja. */}
                  <span className={field ? "text-base break-words" : "break-words"}>{order.service.address}</span>
                  {order.service.notes && (
                    <span className={field ? "block text-base break-words text-muted-foreground" : "block break-words text-muted-foreground"}>
                      {order.service.notes}
                    </span>
                  )}
                </Row>
              </dl>
              <div className="flex min-w-0 flex-col gap-3">
                <MapView
                  className="h-56"
                  label={markers.length > 1 ? "Peta lokasi layanan dan posisi penanggung jawab" : "Peta lokasi layanan"}
                  markers={markers}
                />
                {/* Matriks 2.3 dan 2.4 kolom W (usulan D325): jarak hanya panduan, keputusan tetap Haversine server. */}
                {viewer.isAssignee && (order.status === "PAID" || order.status === "ON_THE_WAY") && (
                  <>
                    {order.status === "ON_THE_WAY" && workerPosition && (
                      <p className="text-sm text-muted-foreground">
                        Sekitar {formatJarak(haversineMeters(workerPosition, { lat: order.service.latitude, lng: order.service.longitude }))} dari
                        lokasi (perkiraan)
                      </p>
                    )}
                    <Button asChild variant="outline" size={field ? "lg" : "md"}>
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${order.service.latitude},${order.service.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink aria-hidden />
                        Buka di Google Maps
                      </a>
                    </Button>
                  </>
                )}
              </div>
            </div>
          </section>
        </div>

        <aside
          className={
            field
              ? cn(
                  "flex min-w-0 flex-col gap-5 rounded-lg border border-border bg-card p-4 empty:hidden",
                  split && "lg:sticky lg:top-24 lg:col-span-2 lg:row-span-2 lg:p-5",
                )
              : "flex min-w-0 flex-col gap-5 rounded-lg border border-border bg-card p-4 md:p-5 lg:sticky lg:top-24 lg:col-span-2 lg:row-span-2"
          }
        >
          {/* Null untuk pendamping (D300, H185): tanpa seksi harga. */}
          {order.price && (
            <section aria-labelledby="judul-harga" className="flex flex-col gap-4">
              <h2 id="judul-harga" className="text-h3 font-semibold">
                Rincian harga
              </h2>
              <PriceBreakdown price={order.price} earning={viewer.isOwner && earnsForProvider(order.status) ? order.price : undefined} />
            </section>
          )}
          <OrderActionBar
            actions={actions}
            onRun={(action) => handlers[action.id]?.() ?? Promise.resolve()}
            // Usulan D323: area pekerja memakai tombol lg 48 px di semua lebar, PRD Frontend 5.7.
            size={field ? "lg" : "md"}
          />
        </aside>

        {readsMessages(viewer) ? (
          <OrderTabs order={order} viewer={viewer} self={self} meId={meId} now={now} split={split} />
        ) : (
          <section aria-labelledby="judul-riwayat" className={cn("flex min-w-0 flex-col gap-3", split && "lg:col-span-3")}>
            <h2 id="judul-riwayat" className="text-h3 font-semibold">
              Riwayat
            </h2>
            <OrderTimeline orderId={order.id} self={self} />
          </section>
        )}
      </div>
      {actions.length > 0 && <OrderActionBarSpacer />}
    </>
  )
}

/** Penampil area pekerja: penanggung jawab, pendamping, atau penerima tawaran. */
const fieldViewer = (v: Viewer) => v.isAssignee || v.isCrew || v.isOfferRecipient

/**
 * Pesan dalam order hanya untuk client, pemilik, dan penanggung jawab (H71). Pendamping dan penerima tawaran
 * ditolak API, jadi mereka hanya mendapat Riwayat, tanpa memanggil endpoint pesan sama sekali (D300).
 */
const readsMessages = (v: Viewer) => v.isClient || v.isOwner || v.isAssignee

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  )
}

function OrderTabs({
  order,
  viewer,
  self,
  meId,
  now,
  split,
}: {
  order: Order
  viewer: Viewer
  self: OrderActorType | null
  meId: string
  now: Date
  split: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const fromUrl = params.get("tab")
  const tab = TABS.some((t) => t === fromUrl) ? (fromUrl as string) : DEFAULT_TAB
  // Kunci yang sama dengan panel: satu permintaan, dipakai untuk lencana saat tab Pesan tertutup.
  const messages = useOrderMessages(order.id)
  const unread = unreadFromOtherSide(mergeMessages(messages.data?.pages.map((p) => p.data) ?? []), viewer, meId).length

  function change(next: string) {
    const q = new URLSearchParams(params.toString())
    q.set("tab", next)
    router.replace(`${pathname}?${q.toString()}`, { scroll: false })
  }

  return (
    <Tabs value={tab} onValueChange={change} className={cn("min-w-0", split && "lg:col-span-3")}>
      <TabsList aria-label="Pesan dan riwayat pesanan" className="w-full sm:w-auto">
        <TabsTrigger value="pesan">
          Pesan
          {tab !== "pesan" && unread > 0 && (
            <>
              <span aria-hidden className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-subtle px-1.5 text-xs font-semibold text-brand-subtle-foreground tabular-nums">
                {unread}
              </span>
              <span className="sr-only">{`, ${unread} pesan belum dibaca`}</span>
            </>
          )}
        </TabsTrigger>
        <TabsTrigger value="riwayat">Riwayat</TabsTrigger>
      </TabsList>
      <TabsContent value="pesan" className="pt-2">
        <OrderMessagesPanel order={order} viewer={viewer} meId={meId} now={now} visible={tab === "pesan"} />
      </TabsContent>
      <TabsContent value="riwayat" className="pt-2">
        <OrderTimeline orderId={order.id} self={self} />
      </TabsContent>
    </Tabs>
  )
}

export function OrderDetailSkeleton({ field = false }: { field?: boolean }) {
  return (
    <div
      className={cn("grid w-full gap-6 lg:grid-cols-5 lg:gap-8", !field && "mx-auto max-w-3xl lg:max-w-none")}
      aria-busy="true"
      aria-label="Memuat pesanan"
    >
      <div className="flex flex-col gap-6 lg:col-span-3">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-11 w-36" />
          <Skeleton className="h-9 w-3/4" />
          <div className="flex gap-2">
            <Skeleton className="h-7 w-40 rounded-full" />
            <Skeleton className="h-7 w-24 rounded-full" />
          </div>
          <Skeleton className="h-5 w-64" />
        </div>
        <Skeleton className="h-28 w-full rounded-lg" />
        <Skeleton className="h-80 w-full rounded-lg" />
      </div>
      <Skeleton className="h-64 w-full rounded-lg lg:col-span-2" />
    </div>
  )
}
