"use client"

import { Briefcase, ChevronRight } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { EmptyState } from "@/components/shared/empty-state"
import { ModeBadge } from "@/components/shared/mode-badge"
import { EnumBadge } from "@/components/shared/status-badge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Pagination } from "@/components/ui/pagination"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { errorView, TableSkeleton } from "@/features/wallet/components/wallet-tables"
import { ACTION_ICON } from "@/lib/action-icons"
import { LISTING_STATUS_META, PRICE_UNIT_SUFFIX } from "@/lib/enum-labels"
import { formatRupiah } from "@/lib/format"
import type { ListingStatus } from "@/types/api/enums"
import type { OwnerListing } from "@/types/api/listing"
import { useMyListings } from "../queries"

const PAGE_SIZE = 20

const TABS = [
  { value: "semua", label: "Semua", status: undefined },
  { value: "tayang", label: "Tayang", status: "ACTIVE" },
  { value: "draf", label: "Draf", status: "DRAFT" },
  { value: "nonaktif", label: "Nonaktif", status: "INACTIVE" },
] as const satisfies readonly { value: string; label: string; status: ListingStatus | undefined }[]
type Tab = (typeof TABS)[number]

const parseTab = (value: string | null): Tab => TABS.find((t) => t.value === value) ?? TABS[0]
const parsePage = (value: string | null) => {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : 1
}

/**
 * /usaha/jasa (PRD Frontend 4.2, W4b): jasa milik usaha termasuk DRAFT dan INACTIVE (D91). Tab status dan
 * halaman tabel di URL (DS 10). Jasa yang ditangguhkan admin hanya tampil di tab Semua.
 */
export function MyListingsPage() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const tab = parseTab(params.get("status"))
  const page = parsePage(params.get("halaman"))
  const href = (next: { tab: Tab; page: number }) => {
    const query = new URLSearchParams()
    if (next.tab.value !== "semua") query.set("status", next.tab.value)
    if (next.page > 1) query.set("halaman", String(next.page))
    const text = query.toString()
    return text ? `${pathname}?${text}` : pathname
  }

  return (
    <div className="flex w-full flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h1 font-bold text-balance">Jasa saya</h1>
        <Button asChild>
          <Link href="/usaha/jasa/baru">
            <ACTION_ICON.tambah aria-hidden />
            Buat jasa
          </Link>
        </Button>
      </header>
      <Tabs value={tab.value} onValueChange={(next) => router.replace(href({ tab: parseTab(next), page: 1 }), { scroll: false })}>
        <TabsList className="w-full sm:w-auto">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="px-3">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <ListingsTable tab={tab} page={page} href={(p) => href({ tab, page: p })} />
    </div>
  )
}

function ListingsTable({ tab, page, href }: { tab: Tab; page: number; href: (page: number) => string }) {
  const { data, error, isPending, refetch } = useMyListings({ status: tab.status, page, limit: PAGE_SIZE })
  if (isPending) return <TableSkeleton label="Memuat jasa" columns={5} />
  if (!data) return errorView(error, () => void refetch())
  const total = data.meta?.total ?? data.data.length
  if (total === 0) {
    return tab.status ? (
      <EmptyState
        icon={Briefcase}
        title={`Belum ada jasa berstatus ${LISTING_STATUS_META[tab.status].label.toLowerCase()}`}
        description="Jasa lain ada di tab Semua."
        className="rounded-lg border border-dashed border-border"
      />
    ) : (
      <EmptyState
        icon={Briefcase}
        title="Belum ada jasa"
        description="Buat jasa pertamamu. Jasa tersimpan sebagai draf sampai kamu menayangkannya."
        className="rounded-lg border border-dashed border-border"
        action={
          <Button asChild>
            <Link href="/usaha/jasa/baru">
              <ACTION_ICON.tambah aria-hidden />
              Buat jasa pertamamu
            </Link>
          </Button>
        }
      />
    )
  }
  return (
    <div className="flex flex-col gap-4">
      {/* Ponsel: daftar bertumpuk, karena tabel lima kolom menjepit judul jasa. Tabel mulai xl, karena sidebar ikut memakan lebar di lg. */}
      <ul aria-label="Daftar jasa" className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card xl:hidden">
        {data.data.map((listing) => (
          <li key={listing.id}>
            <ListingRow listing={listing} />
          </li>
        ))}
      </ul>
      <div className="hidden xl:block">
        <Table label="Daftar jasa" className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead>Jasa</TableHead>
              <TableHead className="w-48">Status</TableHead>
              <TableHead className="w-36">Cara pesan</TableHead>
              <TableHead numeric className="w-36">
                Harga mulai
              </TableHead>
              <TableHead className="w-28">
                <span className="sr-only">Aksi</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.data.map((listing) => (
              <TableRow key={listing.id}>
                <TableCell className="whitespace-normal break-words">
                  <span className="block font-medium">{listing.title}</span>
                  <span className="block text-sm text-muted-foreground">{listing.subcategory.name}</span>
                </TableCell>
                <TableCell>
                  <Statuses listing={listing} />
                </TableCell>
                <TableCell>
                  <Modes listing={listing} />
                </TableCell>
                <TableCell numeric>
                  <Price listing={listing} />
                </TableCell>
                <TableCell>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/usaha/jasa/${listing.id}`}>
                      Kelola<span className="sr-only">{` ${listing.title}`}</span>
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Pagination page={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} href={href} />
    </div>
  )
}

function Statuses({ listing }: { listing: OwnerListing }) {
  return (
    <div className="flex flex-wrap items-start gap-1">
      <EnumBadge meta={LISTING_STATUS_META[listing.status]} />
      {listing.attributes_need_update && <Badge tone="warning">Perlu dilengkapi</Badge>}
    </div>
  )
}

function Modes({ listing }: { listing: OwnerListing }) {
  return (
    <div className="flex flex-wrap gap-1">
      {listing.supports_scheduled && <ModeBadge mode="SCHEDULED" />}
      {listing.supports_available_now && <ModeBadge mode="AVAILABLE_NOW" />}
    </div>
  )
}

function Price({ listing }: { listing: OwnerListing }) {
  const suffix = PRICE_UNIT_SUFFIX[listing.price_unit]
  return (
    <span className="tabular-nums">
      {formatRupiah(listing.price)}
      {suffix && <span className="text-muted-foreground"> {suffix}</span>}
    </span>
  )
}

/** Satu jasa di daftar ponsel: seluruh baris tautan ke editor. */
function ListingRow({ listing }: { listing: OwnerListing }) {
  return (
    <Link href={`/usaha/jasa/${listing.id}`} className="flex items-center gap-3 px-4 py-4 outline-none transition-colors duration-150 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="flex flex-col gap-0.5">
          <span className="font-medium break-words">{listing.title}</span>
          <span className="text-sm text-muted-foreground">
            {listing.subcategory.name} · Mulai <Price listing={listing} />
          </span>
        </span>
        <Statuses listing={listing} />
        <Modes listing={listing} />
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
    </Link>
  )
}
