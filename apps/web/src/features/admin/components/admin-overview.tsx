"use client"

import { Landmark, MessageSquareWarning, Repeat, Store, type LucideIcon } from "lucide-react"
import Link from "next/link"
import { LINK_CLASS } from "@/components/shared/link-class"
import { Skeleton } from "@/components/ui/skeleton"
import { formatAngka } from "@/lib/format"
import type { AdminQueue } from "../api"
import { useQueueCount } from "../queries"

interface Count {
  queue: AdminQueue
  status: string | null
  label: string
  href: string
}

const CARDS: { title: string; icon: LucideIcon; counts: Count[] }[] = [
  {
    title: "Komplain",
    icon: MessageSquareWarning,
    counts: [
      { queue: "disputes", status: "OPEN", label: "baru dibuka", href: "/admin/komplain" },
      { queue: "disputes", status: "UNDER_REVIEW", label: "sedang ditinjau", href: "/admin/komplain?status=UNDER_REVIEW" },
    ],
  },
  {
    title: "Pencairan",
    icon: Landmark,
    counts: [{ queue: "withdrawals", status: "REQUESTED", label: "menunggu persetujuan", href: "/admin/pencairan" }],
  },
  {
    title: "Pendaftaran penyedia",
    icon: Store,
    counts: [{ queue: "provider-applications", status: "PENDING", label: "menunggu verifikasi", href: "/admin/penyedia" }],
  },
  {
    title: "Perubahan tipe",
    icon: Repeat,
    counts: [{ queue: "type-upgrade-requests", status: null, label: "menunggu keputusan", href: "/admin/perubahan-tipe" }],
  },
]

/** /admin: ringkasan antrean (PRD Frontend 4.2). Laporan singkat menyusul di W7b. */
export function AdminOverview() {
  return (
    <div className="flex w-full flex-col gap-6">
      <h1 className="text-h1 font-bold text-balance">Ringkasan</h1>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {CARDS.map((card) => (
          <li key={card.title} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 md:p-5">
            <h2 className="flex items-center gap-2 text-h3 font-semibold">
              <card.icon aria-hidden className="size-5 text-muted-foreground" />
              {card.title}
            </h2>
            <ul className="flex flex-col gap-1">
              {card.counts.map((c) => (
                <li key={c.href}>
                  <QueueCount count={c} />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  )
}

function QueueCount({ count }: { count: Count }) {
  const { data, isPending, isError, refetch } = useQueueCount(count.queue, count.status)
  if (isPending) return <Skeleton className="h-11 w-40" aria-label={`Memuat jumlah ${count.label}`} />
  if (isError || data === undefined)
    return (
      <button type="button" className={`${LINK_CLASS} min-h-11 text-sm`} onClick={() => void refetch()}>
        Jumlah gagal dimuat, coba lagi
      </button>
    )
  return (
    <Link
      href={count.href}
      className="group flex min-h-11 items-baseline gap-2 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
    >
      <span className="text-h2 font-bold tabular-nums">{formatAngka(data)}</span>
      <span className="text-sm text-muted-foreground underline-offset-4 group-hover:underline">{count.label}</span>
    </Link>
  )
}
