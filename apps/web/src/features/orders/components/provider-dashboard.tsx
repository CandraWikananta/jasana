"use client"

import { Zap } from "lucide-react"
import Link from "next/link"
import { Countdown } from "@/components/shared/countdown"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { LINK_CLASS } from "@/components/shared/link-class"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { MoneyText } from "@/components/shared/money-text"
import { useWallet } from "@/features/wallet/queries"
import { getCapabilities } from "@/features/auth/capabilities"
import { useMe } from "@/features/auth/queries"
import { PublicProfileLink } from "@/features/providers/components/public-profile-link"
import { RegistrationSummary } from "@/features/providers/components/registration-status"
import { useMyProvider } from "@/features/providers/queries"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import { useRealtimeStatus } from "@/lib/socket"
import type { Me } from "@/types/api/auth"
import type { OrderDetail } from "@/types/api/order"
import { useProviderPendingOrders } from "../queries"
import { useClaimedElsewhereToast } from "../use-claimed-elsewhere-toast"
import { OfferCard } from "./offer-card"
import { OrderCard, OrderCardSkeleton } from "./order-card"

const OFFER_POLL_MS = 10_000

/**
 * /usaha (PRD Frontend 4.2, W5a): tawaran Sekarang realtime, pesanan Terjadwal yang menunggu respons,
 * dan ringkasan saldo (W6, kunci query sama dengan /usaha/saldo). Sumbernya satu daftar server (usulan D307):
 * `order:offer`, `order:offer_closed`, dan `order:created` hanya menginvalidasi. Dialog dan konfirmasi
 * kartu ada di dalam ResetOnLeave, jadi dibuang saat halaman ditinggal (pola D284).
 */
export function ProviderDashboard() {
  return (
    <ResetOnLeave>
      <Dashboard />
    </ResetOnLeave>
  )
}

function Dashboard() {
  const { data: me } = useMe()
  const verified = getCapabilities(me).isVerifiedProvider

  return (
    <div className="flex w-full flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h1 font-bold text-balance">Usaha saya</h1>
        <PublicProfileLink />
      </header>
      {me && verified ? <Verified me={me} /> : me && <Unverified />}
    </div>
  )
}

/** Usaha yang belum VERIFIED: status pendaftaran dari GET /providers/me (usulan D351), bukan endpoint pesanan yang pasti 403. */
function Unverified() {
  const provider = useMyProvider()
  if (provider.isPending) return <Skeleton className="h-32 w-full max-w-2xl rounded-lg" />
  if (provider.isError || !provider.data) {
    return (
      <ErrorState
        message={getErrorMessage(provider.error instanceof ApiError ? provider.error.code : "NOT_FOUND")}
        onRetry={() => void provider.refetch()}
      />
    )
  }
  return (
    <div className="max-w-2xl">
      <RegistrationSummary provider={provider.data} />
    </div>
  )
}

function Verified({ me }: { me: Me }) {
  useClaimedElsewhereToast()
  const realtime = useRealtimeStatus()
  const pending = useProviderPendingOrders({ refetchInterval: realtime === "disconnected" ? OFFER_POLL_MS : false })
  const orders = pending.data?.pages.flatMap((page) => page.data) ?? []
  const offers = orders.filter((o) => o.booking_mode === "AVAILABLE_NOW")
  const scheduled = orders.filter((o) => o.booking_mode === "SCHEDULED")
  const total = pending.data?.pages[0]?.meta?.total ?? 0

  return (
    <div className="grid gap-8 xl:grid-cols-3 xl:items-start">
      <div className="flex min-w-0 flex-col gap-8 xl:col-span-2">
        <section aria-labelledby="judul-tawaran" className="flex flex-col gap-4">
          <h2 id="judul-tawaran" className="text-h2 font-semibold">
            Tawaran sekarang
          </h2>
          {pending.isPending ? (
            <div className="grid gap-4 md:grid-cols-2" aria-busy="true" aria-label="Memuat tawaran">
              <Skeleton className="h-64 w-full rounded-lg" />
              <Skeleton className="h-64 w-full rounded-lg" />
            </div>
          ) : pending.isError && !pending.data ? (
            <ErrorState
              message={getErrorMessage(pending.error instanceof ApiError ? pending.error.code : null)}
              onRetry={() => void pending.refetch()}
            />
          ) : offers.length === 0 ? (
            <EmptyState
              icon={Zap}
              title="Belum ada tawaran"
              description="Pesanan Sekarang untuk jasamu muncul di sini begitu pelanggan memesan. Biarkan halaman ini terbuka."
              className="rounded-lg border border-dashed border-border"
            />
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {offers.map((order) => (
                <li key={order.id} className="min-w-0">
                  <OfferCard order={order} me={me} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="judul-menunggu" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <h2 id="judul-menunggu" className="text-h2 font-semibold">
              Perlu ditindaklanjuti
            </h2>
            <Link href="/usaha/pesanan?tab=baru" className={`${LINK_CLASS} inline-flex min-h-11 items-center text-sm`}>
              {total > 0 ? `Lihat semua pesanan baru (${total})` : "Lihat semua pesanan"}
            </Link>
          </div>
          {pending.isPending ? (
            <ul className="flex flex-col gap-3" aria-busy="true" aria-label="Memuat pesanan">
              <li>
                <OrderCardSkeleton />
              </li>
            </ul>
          ) : pending.isError && !pending.data ? null : scheduled.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
              Tidak ada pesanan terjadwal yang menunggu responsmu.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {scheduled.map((order) => (
                <li key={order.id}>
                  <PendingScheduled order={order} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <aside aria-labelledby="judul-saldo" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 md:p-5">
        <h2 id="judul-saldo" className="text-h3 font-semibold">
          Saldo
        </h2>
        <WalletSummary />
        <Button asChild variant="outline" className="self-start">
          <Link href="/usaha/saldo">Buka saldo</Link>
        </Button>
      </aside>
    </div>
  )
}

function WalletSummary() {
  const wallet = useWallet()
  if (wallet.isPending) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true" aria-label="Memuat saldo">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    )
  }
  if (!wallet.data) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">{getErrorMessage(wallet.error instanceof ApiError ? wallet.error.code : null)}</p>
        <Button icon={ACTION_ICON.ulangi} variant="outline" size="sm" onClick={() => void wallet.refetch()}>
          Coba lagi
        </Button>
      </div>
    )
  }
  return (
    <dl className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <dt className="text-sm text-muted-foreground">Saldo tersedia</dt>
        <dd>
          <MoneyText amount={wallet.data.balance_available} className="text-h2 font-bold" />
        </dd>
      </div>
      <div className="flex flex-col gap-0.5">
        <dt className="text-sm text-muted-foreground">Saldo tertahan</dt>
        <dd className="flex flex-col gap-0.5">
          <MoneyText amount={wallet.data.balance_pending} className="text-h3 font-semibold" />
          <span className="text-sm text-muted-foreground">Dana pesanan ditahan sampai batas komplain lewat.</span>
        </dd>
      </div>
    </dl>
  )
}

function PendingScheduled({ order }: { order: OrderDetail }) {
  return (
    <OrderCard
      order={order}
      href={`/usaha/pesanan/${order.id}`}
      showProvider={false}
      extra={
        order.response_deadline_at && (
          <Countdown until={order.response_deadline_at} label="Sisa waktu respons" expiredText="Waktu respons habis" className="text-muted-foreground" />
        )
      }
    />
  )
}
