"use client"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useState, useSyncExternalStore } from "react"
import { Countdown } from "@/components/shared/countdown"
import { StatusBanner, type BannerTone } from "@/components/shared/status-banner"
import { Skeleton } from "@/components/ui/skeleton"
import { NotificationBell } from "@/components/layout/notification-bell"
import { StatusTabs } from "@/features/admin/components/admin-shared"
import { OrderActionBar } from "@/features/orders/components/order-action-bar"
import { OrderTimeline } from "@/features/orders/components/order-timeline"
import { ME, NOW, at, makeOrder } from "@/features/orders/order-actions.fixtures"
import { getOrderActions, getViewer } from "@/features/orders/order-actions"
import { qk } from "@/lib/query-keys"
import type { OrderHistoryEntry } from "@/types/api/order"

// Komponen bersama pesanan di galeri (H174). Data contoh tetap, tanpa API: OrderTimeline dan NotificationBell
// membaca dari QueryClient lokal yang cache-nya sudah diisi, dengan staleTime tak terbatas supaya tidak refetch.

const CAPTION = "text-xs font-medium text-muted-foreground"

const BANNERS: { tone: BannerTone; title: string; body: string }[] = [
  { tone: "success", title: "Pesanan selesai", body: "Terima kasih, dana diteruskan ke penyedia setelah masa komplain berakhir." },
  { tone: "warning", title: "Menunggu pembayaran", body: "Selesaikan pembayaran sebelum batas waktu, atau pesanan dibatalkan otomatis." },
  { tone: "info", title: "Penanggung jawab sedang menuju lokasimu", body: "Kamu bisa memantau posisinya di peta." },
  { tone: "destructive", title: "Pesanan dalam komplain", body: "Admin sedang memeriksa bukti dari kedua pihak." },
  { tone: "neutral", title: "Pesanan dibatalkan", body: "Dana dikembalikan ke metode pembayaranmu." },
]

export function StatusBannerDemo() {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {BANNERS.map((b) => (
        <StatusBanner key={b.tone} tone={b.tone} title={b.title}>
          <p>{b.body}</p>
        </StatusBanner>
      ))}
    </div>
  )
}

const noopSubscribe = () => () => {}

export function CountdownDemo() {
  // Batas dibuat sekali saat galeri dibuka; komponen membaca timestamp, bukan detik (Matriks 3.1 aturan 1).
  // Date.now() berbeda di server dan browser, jadi Countdown baru dirender setelah halaman aktif di browser;
  // saat render server dan hydration tempatnya skeleton satu baris (jebakan web 7, H174).
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false)
  const [until] = useState(() => ({
    soon: new Date(Date.now() + 4 * 60_000 + 30_000).toISOString(),
    later: new Date(Date.now() + 26 * 60 * 60_000).toISOString(),
    over: new Date(Date.now() - 60_000).toISOString(),
  }))
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <StatusBanner tone="warning" title="Menunggu pembayaran">
        {mounted ? <Countdown until={until.soon} label="Sisa waktu bayar" /> : <CountdownPlaceholder />}
      </StatusBanner>
      <StatusBanner tone="info" title="Menunggu konfirmasi penyedia">
        {mounted ? <Countdown until={until.later} label="Batas konfirmasi" /> : <CountdownPlaceholder />}
      </StatusBanner>
      <StatusBanner tone="warning" title="Batas waktu habis">
        {mounted ? <Countdown until={until.over} label="Sisa waktu bayar" /> : <CountdownPlaceholder />}
      </StatusBanner>
    </div>
  )
}

const CountdownPlaceholder = () => <Skeleton className="h-5 w-40" />

const BAR_ORDER = makeOrder({ status: "PENDING_ACCEPTANCE", assigned_worker: null, crew: [], response_deadline_at: at(30) })

export function OrderActionBarDemo() {
  const actions = getOrderActions(BAR_ORDER, getViewer(BAR_ORDER, ME.owner, {}), NOW)
  return (
    <div className="flex flex-col gap-2">
      <p className={CAPTION}>Pemilik usaha, pesanan terjadwal baru. Tombol tidak mengirim apa pun di galeri.</p>
      {/* transform-gpu membuat kotak ini jadi acuan posisi fixed, jadi di bawah lg bar menempel di bawah kotak
          peraga, bukan di bawah layar galeri. */}
      <div className="relative min-h-40 transform-gpu overflow-hidden rounded-lg border border-dashed border-border lg:min-h-0 lg:p-4">
        <OrderActionBar actions={actions} onRun={async () => undefined} />
      </div>
    </div>
  )
}

const HISTORY: OrderHistoryEntry[] = [
  { id: "h1", from_status: null, to_status: "PENDING_ACCEPTANCE", actor: "CLIENT", changed_by_user_id: null, reason: null, created_at: at(-180) },
  { id: "h2", from_status: "PENDING_ACCEPTANCE", to_status: "ACCEPTED", actor: "PROVIDER", changed_by_user_id: null, reason: null, created_at: at(-150) },
  { id: "h3", from_status: "ACCEPTED", to_status: "PAID", actor: "SYSTEM", changed_by_user_id: null, reason: null, created_at: at(-140) },
  { id: "h4", from_status: "PAID", to_status: "ON_THE_WAY", actor: "WORKER", changed_by_user_id: null, reason: null, created_at: at(-20) },
]
const DEMO_ORDER_ID = "00000000-0000-4000-8000-0000000000d1"

function seededClient(): QueryClient {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
  client.setQueryData(qk.orders.history(DEMO_ORDER_ID), HISTORY)
  client.setQueryData(qk.notificationsUnread, 3)
  return client
}

export function OrderTimelineBellDemo() {
  const [client] = useState(seededClient)
  return (
    <QueryClientProvider client={client}>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
          <p className={CAPTION}>OrderTimeline, dilihat pelanggan</p>
          <OrderTimeline orderId={DEMO_ORDER_ID} self="CLIENT" />
        </div>
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
          <p className={CAPTION}>NotificationBell, 3 belum dibaca</p>
          <div className="flex gap-2">
            <NotificationBell href="/notifikasi" active={false} />
            <NotificationBell href="/notifikasi" active />
          </div>
        </div>
      </div>
    </QueryClientProvider>
  )
}

const TAB_OPTIONS = [
  { value: "REQUESTED", label: "Menunggu" },
  { value: "COMPLETED", label: "Selesai" },
  { value: "REJECTED", label: "Ditolak" },
] as const

export function StatusTabsDemo() {
  const [value, setValue] = useState<(typeof TAB_OPTIONS)[number]["value"] | null>("REQUESTED")
  return (
    <div className="flex flex-col gap-2">
      <StatusTabs value={value} options={TAB_OPTIONS} onChange={setValue} label="Status pencairan" />
      <p className={CAPTION}>Terpilih: {value ?? "Semua"}</p>
    </div>
  )
}
