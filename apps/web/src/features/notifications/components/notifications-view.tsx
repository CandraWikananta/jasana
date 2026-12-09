"use client"

import { BellOff, CheckCheck } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/shared/empty-state"
import { LINK_CLASS } from "@/components/shared/link-class"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { Button } from "@/components/ui/button"
import { Pagination } from "@/components/ui/pagination"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getCapabilities, type Capabilities } from "@/features/auth/capabilities"
import { useMe } from "@/features/auth/queries"
import { errorView } from "@/features/wallet/components/wallet-tables"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import { formatRelatif, formatTanggalJam } from "@/lib/time"
import { cn } from "@/lib/utils"
import type { NotificationDto } from "@/types/api/notification"
import { NOTIFICATIONS_PAGE_SIZE, type NotificationFilter } from "../api"
import { AREA_LABEL, notificationArea, notificationHref } from "../notification-link"
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from "../queries"

/**
 * Satu feed per akun (usulan D372), dirender di /notifikasi, /usaha/notifikasi, /pekerja/notifikasi, dan
 * /admin/notifikasi dalam layout area masing-masing. Angka di lonceng menghitung seluruh akun, jadi daftar
 * juga tidak disaring per area. Pemanggil membungkus dengan Suspense karena useSearchParams.
 */
export function NotificationsView() {
  return (
    <ResetOnLeave>
      <View />
    </ResetOnLeave>
  )
}

/** Filter dan halaman di URL (usulan D373): `?filter=belum&halaman=2`; bawaan tidak ditulis. */
function useNotificationParams() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const filter: NotificationFilter = params.get("filter") === "belum" ? "belum" : "semua"
  const n = Number(params.get("halaman"))
  const page = Number.isInteger(n) && n > 0 ? n : 1
  const href = (next: { filter?: NotificationFilter; page?: number }) => {
    const query = new URLSearchParams(params)
    query.delete("filter")
    query.delete("halaman")
    if ((next.filter ?? filter) === "belum") query.set("filter", "belum")
    if ((next.page ?? 1) > 1) query.set("halaman", String(next.page))
    const qs = query.toString()
    return qs ? `${pathname}?${qs}` : pathname
  }
  return { filter, page, href, setFilter: (f: NotificationFilter) => router.replace(href({ filter: f }), { scroll: false }) }
}

/** Waktu relatif diperbarui tiap menit selama halaman terbuka. */
function useMinuteClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

function View() {
  const { filter, page, href, setFilter } = useNotificationParams()
  const { data, error, isPending, refetch } = useNotifications(filter, page)
  const { data: me } = useMe()
  const caps = getCapabilities(me)
  const markAll = useMarkAllNotificationsRead()
  const unread = data?.unread ?? 0

  function readAll() {
    markAll.mutate(undefined, {
      onSuccess: () => toast("Semua notifikasi sudah dibaca"),
      onError: (err) => toast(getErrorMessage(err instanceof ApiError ? err.code : null)),
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h1 className="text-h1 font-bold text-balance">Notifikasi</h1>
        <Button variant="outline" onClick={readAll} disabled={unread === 0 || markAll.isPending}>
          <CheckCheck aria-hidden />
          {markAll.isPending ? "Menandai…" : "Tandai semua dibaca"}
        </Button>
      </div>

      <Tabs value={filter} onValueChange={(v) => setFilter(v as NotificationFilter)}>
        <TabsList aria-label="Saring notifikasi" className="w-full sm:w-auto">
          <TabsTrigger value="semua">Semua</TabsTrigger>
          <TabsTrigger value="belum">
            Belum dibaca
            {unread > 0 && (
              <>
                <span
                  aria-hidden
                  className={cn(
                    "flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums",
                    filter === "belum" ? "bg-primary text-primary-foreground" : "bg-brand-subtle text-brand-subtle-foreground",
                  )}
                >
                  {unread > 99 ? "99+" : unread}
                </span>
                <span className="sr-only">{`, ${unread} belum dibaca`}</span>
              </>
            )}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {isPending ? (
        <ListSkeleton />
      ) : error && !data ? (
        errorView(error, () => void refetch())
      ) : !data || data.total === 0 ? (
        // Kosong dari total, bukan dari butir halaman ini: halaman di atas jumlah halaman dikoreksi Pagination (D391).
        filter === "belum" ? (
          <EmptyState
            icon={CheckCheck}
            title="Semua notifikasi sudah dibaca"
            description="Kabar baru tentang pesanan dan akunmu akan muncul di sini."
            className="rounded-lg border border-dashed border-border"
            action={
              <Link href={href({ filter: "semua" })} replace scroll={false} className={`${LINK_CLASS} inline-flex min-h-11 items-center text-sm`}>
                Lihat semua notifikasi
              </Link>
            }
          />
        ) : (
          <EmptyState
            icon={BellOff}
            title="Belum ada notifikasi"
            description="Kabar tentang pesanan, pembayaran, dan akunmu akan muncul di sini."
            className="rounded-lg border border-dashed border-border"
          />
        )
      ) : (
        <>
          <NotificationList items={data.items} caps={caps} />
          <Pagination page={page} totalPages={Math.max(1, Math.ceil(data.total / NOTIFICATIONS_PAGE_SIZE))} href={(p) => href({ page: p })} />
        </>
      )}
    </div>
  )
}

function ListSkeleton() {
  return (
    <ul aria-busy="true" aria-label="Memuat notifikasi" className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
      {[0, 1, 2, 3, 4].map((i) => (
        <li key={i} className="flex gap-3 p-4">
          <Skeleton className="mt-1 size-2.5 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-5 w-3/5" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-24" />
          </div>
        </li>
      ))}
    </ul>
  )
}

function NotificationList({ items, caps }: { items: NotificationDto[]; caps: Capabilities }) {
  const now = useMinuteClock()
  const markRead = useMarkNotificationRead()
  const read = (n: NotificationDto) => {
    if (!n.is_read) markRead.mutate(n.id)
  }

  return (
    <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
      {items.map((n) => {
        const href = notificationHref(n, caps)
        const area = notificationArea(n, caps)
        const content = <ItemContent n={n} area={area} now={now} />
        const rowClass =
          "flex w-full gap-3 p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        return (
          <li key={n.id}>
            {href ? (
              // Tanda dibaca dikirim tanpa ditunggu, navigasi tetap jalan walau PATCH gagal (usulan D373).
              <Link href={href} onClick={() => read(n)} className={cn(rowClass, "hover:bg-muted")}>
                {content}
              </Link>
            ) : !n.is_read ? (
              <button type="button" onClick={() => read(n)} className={cn(rowClass, "hover:bg-muted")}>
                {content}
                <span className="sr-only">, tandai dibaca</span>
              </button>
            ) : (
              <div className={rowClass}>{content}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function ItemContent({ n, area, now }: { n: NotificationDto; area: ReturnType<typeof notificationArea>; now: Date }) {
  return (
    <>
      <span aria-hidden className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", n.is_read ? "bg-transparent" : "bg-brand-strong")} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className={cn("text-base text-pretty", n.is_read ? "font-medium" : "font-semibold")}>
          {!n.is_read && <span className="sr-only">Belum dibaca: </span>}
          {n.title}
        </span>
        {n.body && <span className="line-clamp-2 text-sm text-muted-foreground">{n.body}</span>}
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <time dateTime={n.created_at} title={formatTanggalJam(n.created_at)}>
            {formatRelatif(n.created_at, now)}
          </time>
          {area && (
            <span className="rounded-full border border-border px-2 py-0.5 font-medium text-foreground">{AREA_LABEL[area]}</span>
          )}
        </span>
      </span>
    </>
  )
}
