"use client"

import { ClipboardList } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import { ORDER_TABS, parseOrderTab, type OrderTab } from "../order-list"
import { useOrders } from "../queries"
import { OrderCard, OrderCardSkeleton } from "./order-card"

// /pesanan (PRD Frontend 4.2, usulan D280). Tab di query URL lewat router.replace (DS 10, D248),
// supaya kembali dari detail tidak menghilangkan pilihan. Pemanggil membungkus dengan Suspense
// karena useSearchParams.
export function OrdersPage() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const tab = parseOrderTab(params.get("tab"))

  function change(next: string) {
    const q = new URLSearchParams(params.toString())
    q.set("tab", next)
    router.replace(`${pathname}?${q.toString()}`, { scroll: false })
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <h1 className="text-h1 font-bold text-balance">Pesanan saya</h1>
      <Tabs value={tab} onValueChange={change}>
        <TabsList className="w-full sm:w-auto">
          {ORDER_TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {/* Hanya tab aktif yang dipasang, jadi hanya satu daftar yang diambil. */}
        <TabsContent value={tab} className="pt-2">
          <OrderList tab={tab} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function OrderList({ tab }: { tab: OrderTab }) {
  const { data, error, isPending, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useOrders(tab)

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
        title={ORDER_TABS.find((t) => t.value === tab)!.empty}
        description="Pesanan yang kamu buat akan muncul di sini."
        action={
          <Button asChild variant="outline">
            <Link href="/cari">Cari jasa</Link>
          </Button>
        }
      />
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {orders.map((order) => (
          <li key={order.id}>
            <OrderCard order={order} />
          </li>
        ))}
      </ul>
      {hasNextPage && (
        <Button variant="outline" className="self-center" loading={isFetchingNextPage} onClick={() => void fetchNextPage()}>
          {isFetchingNextPage ? "Memuat…" : "Muat lebih banyak"}
        </Button>
      )}
    </div>
  )
}
