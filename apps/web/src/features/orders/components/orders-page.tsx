"use client"

import { ClipboardList } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import type { OrderDetail } from "@/types/api/order"
import { CLIENT_ORDER_LIST, PROVIDER_ORDER_LIST, parseTab, tabOf, type OrderListConfig } from "../order-list"
import { useOrders, useProviderPendingOrders } from "../queries"
import { OrderCard, OrderCardSkeleton } from "./order-card"

/** Perbedaan daftar pesanan per area. Bentuk dan perilakunya sama (pola D280). */
interface ListArea {
  list: OrderListConfig
  title: string
  emptyDescription: string
  emptyAction?: { href: string; label: string }
  href: (order: OrderDetail) => string
  showProvider: boolean
}

const CLIENT_AREA: ListArea = {
  list: CLIENT_ORDER_LIST,
  title: "Pesanan saya",
  emptyDescription: "Pesanan yang kamu buat akan muncul di sini.",
  emptyAction: { href: "/cari", label: "Cari jasa" },
  href: (order) => `/pesanan/${order.id}`,
  showProvider: true,
}

const PROVIDER_AREA: ListArea = {
  list: PROVIDER_ORDER_LIST,
  title: "Pesanan usaha",
  emptyDescription: "Pesanan dari pelanggan untuk jasa usahamu akan muncul di sini.",
  href: (order) => `/usaha/pesanan/${order.id}`,
  showProvider: false,
}

// /pesanan (PRD Frontend 4.2, usulan D280). Tab di query URL lewat router.replace (DS 10, D248),
// supaya kembali dari detail tidak menghilangkan pilihan. Pemanggil membungkus dengan Suspense
// karena useSearchParams.
export function OrdersPage() {
  return <OrdersList area={CLIENT_AREA} />
}

/** /usaha/pesanan (W5a, usulan D305): tab Baru bawaan, dengan lencana jumlah pesanan yang menunggu. */
export function ProviderOrdersPage() {
  const pending = useProviderPendingOrders()
  const total = pending.data?.pages[0]?.meta?.total
  return <OrdersList area={PROVIDER_AREA} badges={{ baru: total }} />
}

const BADGE = "flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums"

function OrdersList({ area, badges = {} }: { area: ListArea; badges?: Record<string, number | undefined> }) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const tab = parseTab(area.list, params.get("tab"))

  function change(next: string) {
    const q = new URLSearchParams(params.toString())
    q.set("tab", next)
    router.replace(`${pathname}?${q.toString()}`, { scroll: false })
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <h1 className="text-h1 font-bold text-balance">{area.title}</h1>
      <Tabs value={tab} onValueChange={change}>
        <TabsList className="w-full sm:w-auto">
          {area.list.tabs.map((t) => {
            const count = badges[t.value]
            return (
              // Empat tab usaha muat di 320 px dengan padding lebih rapat di bawah sm.
              <TabsTrigger key={t.value} value={t.value} className="px-2 sm:px-3">
                {t.label}
                {count !== undefined && count > 0 && (
                  <>
                    {/* DS 6.4: lencana pucat di tab tidak aktif, --primary di tab aktif, selalu dengan teks sr-only. */}
                    <span
                      aria-hidden
                      className={`${BADGE} ${tab === t.value ? "bg-primary text-primary-foreground" : "bg-brand-subtle text-brand-subtle-foreground"}`}
                    >
                      {count}
                    </span>
                    <span className="sr-only">{`, ${count} pesanan baru`}</span>
                  </>
                )}
              </TabsTrigger>
            )
          })}
        </TabsList>
        {/* Hanya tab aktif yang dipasang, jadi hanya satu daftar yang diambil. */}
        <TabsContent value={tab} className="pt-2">
          <OrderList area={area} tab={tab} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function OrderList({ area, tab }: { area: ListArea; tab: string }) {
  const { data, error, isPending, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useOrders(area.list, tab)

  if (isPending) {
    return (
      <ul className="flex flex-col gap-3" aria-busy="true" aria-label="Memuat pesanan">
        {[0, 1, 2].map((i) => (
          <li key={i}>
            <OrderCardSkeleton />
          </li>
        ))}
      </ul>
    )
  }
  if (!data) {
    return <ErrorState message={getErrorMessage(error instanceof ApiError ? error.code : null)} onRetry={() => void refetch()} />
  }
  const orders = data.pages.flatMap((page) => page.data)
  if (orders.length === 0) {
    return (
      <EmptyState
        icon={ClipboardList}
        title={tabOf(area.list, tab).empty}
        description={area.emptyDescription}
        action={
          area.emptyAction && (
            <Button asChild variant="outline">
              <Link href={area.emptyAction.href}>{area.emptyAction.label}</Link>
            </Button>
          )
        }
      />
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {orders.map((order) => (
          <li key={order.id}>
            <OrderCard order={order} href={area.href(order)} showProvider={area.showProvider} />
          </li>
        ))}
      </ul>
      {hasNextPage && (
        <Button icon={ACTION_ICON.muatLagi} variant="outline" className="self-center" loading={isFetchingNextPage} onClick={() => void fetchNextPage()}>
          {isFetchingNextPage ? "Memuat…" : "Muat lebih banyak"}
        </Button>
      )}
    </div>
  )
}
