"use client"

import { ClipboardList } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef } from "react"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useMe } from "@/features/auth/queries"
import { OrderCard, OrderCardSkeleton } from "@/features/orders/components/order-card"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import type { OrderDetail } from "@/types/api/order"
import { useDoneTasks, useOpenTasks } from "../queries"
import { isCrewOf, OPEN_TASK_LIMIT, parseWorkerTaskTab, splitWorkerTasks, WORKER_TASK_TABS, type WorkerTaskTab } from "../worker-tasks"

/**
 * /pekerja/tugas (PRD Frontend 4.2, usulan D319). Tab di query URL lewat router.replace (pola D280), jadi
 * kembali dari detail tidak menghilangkan pilihan. Pemanggil membungkus dengan Suspense (useSearchParams).
 */
export function WorkerTasksPage() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const tab = parseWorkerTaskTab(params.get("tab"))
  const listRef = useRef<HTMLDivElement>(null)

  // Di layar yang sangat sempit baris tab bisa digeser: tab aktif (juga dari URL) selalu digeser ke dalam pandangan.
  useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>('[data-state="active"]')
    const list = listRef.current
    if (!active || !list) return
    const left = active.offsetLeft - list.offsetLeft
    if (left < list.scrollLeft) list.scrollLeft = left
    else if (left + active.offsetWidth > list.scrollLeft + list.clientWidth) list.scrollLeft = left + active.offsetWidth - list.clientWidth
  }, [tab])

  function change(next: string) {
    const q = new URLSearchParams(params.toString())
    q.set("tab", next)
    router.replace(`${pathname}?${q.toString()}`, { scroll: false })
  }

  return (
    <div className="flex w-full flex-col gap-5">
      <h1 className="text-h1 font-bold text-balance">Tugas</h1>
      <Tabs value={tab} onValueChange={change}>
        {/* Satu baris 44 px dengan label pendek. Kalau tetap tidak muat (layar sangat sempit), barisnya
            digeser mendatar, bukan dipecah. */}
        <TabsList ref={listRef} className="w-full justify-start overflow-x-auto">
          {WORKER_TASK_TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="px-2 sm:px-3">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {/* Hanya tab aktif yang dipasang. */}
        <TabsContent value={tab} className="flex flex-col gap-3 pt-2">
          <h2 className="text-h3 font-semibold">{WORKER_TASK_TABS.find((t) => t.value === tab)!.title}</h2>
          {tab === "selesai" ? <DoneList /> : <OpenList tab={tab} />}
        </TabsContent>
      </Tabs>
    </div>
  )
}

// Usulan D442: satu kolom di HP, dua kolom mulai md, tiga mulai xl. Kartu tetap seukuran kartu HP (lebar
// sekitar 310 sampai 330 px), jadi baris sentuh 48 px dan teksnya tidak berubah. `li` berupa grid supaya kartu
// setinggi barisnya.
const CARD_GRID = "grid gap-3 md:grid-cols-2 xl:grid-cols-3"

function Skeletons() {
  return (
    <ul className={CARD_GRID} aria-busy="true" aria-label="Memuat tugas">
      {[0, 1].map((i) => (
        <li key={i} className="min-w-0">
          <OrderCardSkeleton />
        </li>
      ))}
    </ul>
  )
}

function Empty({ tab }: { tab: WorkerTaskTab }) {
  const def = WORKER_TASK_TABS.find((t) => t.value === tab)!
  return <EmptyState icon={ClipboardList} title={def.empty} description={def.description} />
}

function TaskCards({ orders, workerId }: { orders: OrderDetail[]; workerId: string }) {
  return (
    <ul className={CARD_GRID}>
      {orders.map((order) => (
        <li key={order.id} className="grid min-w-0">
          <OrderCard
            order={order}
            href={`/pekerja/tugas/${order.id}`}
            showProvider={false}
            extra={isCrewOf(order, workerId) ? <Badge tone="outline" className="mt-1">Pendamping</Badge> : undefined}
          />
        </li>
      ))}
    </ul>
  )
}

function OpenList({ tab }: { tab: Exclude<WorkerTaskTab, "selesai"> }) {
  const { data: me } = useMe()
  const tasks = useOpenTasks()
  const workerId = me?.worker?.id

  if (tasks.isPending || !workerId) return <Skeletons />
  if (!tasks.data) {
    return <ErrorState message={getErrorMessage(tasks.error instanceof ApiError ? tasks.error.code : null)} onRetry={() => void tasks.refetch()} />
  }
  const orders = splitWorkerTasks(tasks.data.data, workerId)[tab]
  const total = tasks.data.meta?.total ?? 0
  return (
    <div className="flex flex-col gap-4">
      {orders.length === 0 ? <Empty tab={tab} /> : <TaskCards orders={orders} workerId={workerId} />}
      {/* Satu halaman cukup untuk seorang pekerja; kalau suatu saat lebih, katakan terus terang. */}
      {total > OPEN_TASK_LIMIT && (
        <p className="text-sm text-muted-foreground">{`Menampilkan ${OPEN_TASK_LIMIT} tugas terbaru dari ${total}.`}</p>
      )}
    </div>
  )
}

function DoneList() {
  const { data: me } = useMe()
  const { data, error, isPending, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useDoneTasks()
  const workerId = me?.worker?.id

  if (isPending || !workerId) return <Skeletons />
  if (!data) return <ErrorState message={getErrorMessage(error instanceof ApiError ? error.code : null)} onRetry={() => void refetch()} />
  const orders = data.pages.flatMap((page) => page.data)
  if (orders.length === 0) return <Empty tab="selesai" />
  return (
    <div className="flex flex-col gap-4">
      <TaskCards orders={orders} workerId={workerId} />
      {hasNextPage && (
        <Button icon={ACTION_ICON.muatLagi} variant="outline" className="self-center" loading={isFetchingNextPage} onClick={() => void fetchNextPage()}>
          {isFetchingNextPage ? "Memuat…" : "Muat lebih banyak"}
        </Button>
      )}
    </div>
  )
}
