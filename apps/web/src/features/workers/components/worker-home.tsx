"use client"

import { ClipboardList, MonitorSmartphone, Zap } from "lucide-react"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { LINK_CLASS } from "@/components/shared/link-class"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { RealtimeIndicator } from "@/components/layout/realtime-indicator"
import { Skeleton } from "@/components/ui/skeleton"
import { useMe } from "@/features/auth/queries"
import { OrderCard, OrderCardSkeleton } from "@/features/orders/components/order-card"
import { useClaimedElsewhereToast } from "@/features/orders/use-claimed-elsewhere-toast"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import { formatSisa } from "@/lib/format"
import { useRealtimeStatus } from "@/lib/socket"
import type { Me } from "@/types/api/auth"
import type { OrderDetail } from "@/types/api/order"
import { useMyMembership, useOpenTasks, useWorkerOffers } from "../queries"
import { splitWorkerTasks } from "../worker-tasks"
import { AvailabilityToggle } from "./availability-toggle"
import { WorkerOfferCard } from "./worker-offer-card"

/** PRD Frontend 8 dan Matriks 5: tawaran diambil ulang tiap 10 detik selama socket terputus. */
const OFFER_POLL_MS = 10_000

/**
 * /pekerja (PRD Frontend 4.2, 5.6, 5.7): ketersediaan, tawaran Sekarang realtime, lalu tugas aktif dan
 * berikutnya. Kartu tawaran dari daftar server (usulan D307); event hanya memicu ambil ulang. Dialog dan
 * konfirmasi kartu dibuang saat halaman ditinggal (ResetOnLeave, pola D284).
 *
 * Usulan D443: mulai lg dua kolom tanpa mengubah urutan DOM (ketersediaan, tawaran, tugas): kiri ketersediaan lalu
 * tugas, kanan tawaran setinggi dua baris karena paling mendesak (hitung mundur). lg dibagi dua sama lebar supaya
 * kolom kiri tidak lebih sempit dari HP; mulai xl 2:3. Baris kedua `1fr` (grid-rows-lead) menampung sisa tinggi
 * kolom tawaran, jadi tidak ada celah di antara ketersediaan dan tugas.
 */
export function WorkerHome() {
  return (
    <ResetOnLeave>
      <Home />
    </ResetOnLeave>
  )
}

function Home() {
  const { data: me } = useMe()
  return (
    <div className="flex w-full flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h1 font-bold text-balance">Beranda</h1>
        <RealtimeIndicator />
      </header>
      {me && <Content me={me} />}
    </div>
  )
}

function Content({ me }: { me: Me }) {
  useClaimedElsewhereToast()
  const membership = useMyMembership()
  const on = membership.data?.is_available === true

  return (
    <div className="flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:grid-rows-lead lg:items-start lg:gap-x-8 xl:grid-cols-5">
      <section aria-labelledby="judul-ketersediaan" className="flex min-w-0 flex-col gap-3 xl:col-span-2">
        <h2 id="judul-ketersediaan" className="sr-only">
          Ketersediaan
        </h2>
        <AvailabilityToggle />
        {on && (
          // PRD Frontend 5.6: tanpa push notification (H42), tawaran hanya masuk selama halaman terbuka.
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <MonitorSmartphone aria-hidden className="mt-0.5 size-4 shrink-0" />
            Biarkan halaman ini terbuka supaya tawaran masuk.
          </p>
        )}
      </section>
      <Offers me={me} on={on} />
      <Tasks workerId={me.worker?.id} />
    </div>
  )
}

function Offers({ me, on }: { me: Me; on: boolean }) {
  const realtime = useRealtimeStatus()
  const membership = useMyMembership()
  const offers = useWorkerOffers({ refetchInterval: realtime === "disconnected" ? OFFER_POLL_MS : false })
  const announcement = useNewOfferAnnouncement(offers.data)

  return (
    <section
      aria-labelledby="judul-tawaran"
      className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 xl:col-span-3 xl:col-start-3"
    >
      <h2 id="judul-tawaran" className="text-h2 font-semibold">
        Tawaran
      </h2>
      {/* DS 1.3b: tawaran baru diumumkan sopan, satu kalimat utuh. */}
      <p className="sr-only" role="status" aria-atomic="true">
        {announcement}
      </p>
      {offers.isPending ? (
        <Skeleton className="h-64 w-full rounded-lg" aria-busy="true" aria-label="Memuat tawaran" />
      ) : offers.isError && !offers.data ? (
        <ErrorState message={getErrorMessage(offers.error instanceof ApiError ? offers.error.code : null)} onRetry={() => void offers.refetch()} />
      ) : offers.data.length === 0 ? (
        <EmptyState
          icon={Zap}
          title="Belum ada tawaran"
          description={
            on
              ? "Pesanan Sekarang di dekatmu muncul di sini begitu pelanggan memesan."
              : "Nyalakan ketersediaan supaya pesanan Sekarang di dekatmu bisa ditawarkan kepadamu."
          }
          className="rounded-lg border border-dashed border-border"
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {offers.data.map((order) => (
            <li key={order.id} className="min-w-0">
              <WorkerOfferCard order={order} me={me} membership={membership.data} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** "Tawaran baru: {jasa}, sisa {waktu}" untuk tawaran yang belum pernah terlihat di layar ini. */
function useNewOfferAnnouncement(offers: OrderDetail[] | undefined): string {
  const seen = useRef<Set<string> | null>(null)
  const [text, setText] = useState("")
  useEffect(() => {
    if (!offers) return
    // Muatan pertama bukan "baru": yang sudah ada saat halaman dibuka tidak diumumkan.
    if (seen.current === null) {
      seen.current = new Set(offers.map((o) => o.id))
      return
    }
    const fresh = offers.filter((o) => !seen.current!.has(o.id))
    for (const o of fresh) seen.current.add(o.id)
    const first = fresh[0]
    if (!first?.response_deadline_at) return
    const left = (new Date(first.response_deadline_at).getTime() - Date.now()) / 1000
    setText(`Tawaran baru: ${first.listing.title}, sisa ${formatSisa(left)}`)
  }, [offers])
  return text
}

function Tasks({ workerId }: { workerId: string | undefined }) {
  const tasks = useOpenTasks()
  const split = workerId && tasks.data ? splitWorkerTasks(tasks.data.data, workerId) : null
  const next = split?.terjadwal[0]
  const shown = split ? [...split.aktif, ...(next ? [next] : [])] : []

  return (
    <section aria-labelledby="judul-tugas" className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-2 xl:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="judul-tugas" className="text-h2 font-semibold">
          Tugas aktif dan berikutnya
        </h2>
        <Link href="/pekerja/tugas" className={`${LINK_CLASS} inline-flex min-h-12 items-center text-sm`}>
          Lihat semua tugas
        </Link>
      </div>
      {tasks.isPending ? (
        <OrderCardSkeleton />
      ) : !tasks.data ? (
        <ErrorState message={getErrorMessage(tasks.error instanceof ApiError ? tasks.error.code : null)} onRetry={() => void tasks.refetch()} />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Belum ada tugas"
          description="Pesanan yang kamu ambil atau yang ditugaskan pemilik usaha kepadamu muncul di sini."
          className="rounded-lg border border-dashed border-border"
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((order) => (
            <li key={order.id}>
              <OrderCard
                order={order}
                href={`/pekerja/tugas/${order.id}`}
                showProvider={false}
                extra={order === next ? <p className="text-sm font-medium text-foreground">Tugas terjadwal berikutnya</p> : undefined}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
