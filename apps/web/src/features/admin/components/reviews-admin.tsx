"use client"

import { Star } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useId, useState } from "react"
import { toast } from "sonner"
import { ActiveFilters } from "@/components/shared/active-filters"
import { EmptyState } from "@/components/shared/empty-state"
import { RatingStars } from "@/components/shared/rating-stars"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { EnumBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import { Pagination } from "@/components/ui/pagination"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { errorView, pagesOf, TableSkeleton, When } from "@/features/wallet/components/wallet-tables"
import { REVIEW_VISIBILITY_META } from "@/lib/enum-labels"
import { formatTanggalJam } from "@/lib/time"
import type { AdminReview } from "@/types/api/admin"
import { useAdminReviews, useSetReviewVisibility } from "../queries"
import { DecisionDialog, DetailRow, StatusFilter, useQueueParams, type PendingDecision } from "./admin-shared"

// Nilai ?status= dalam bahasa UI, bukan true/false, supaya URL terbaca. Tanpa ?status= = semua ulasan
// (usulan D baru W7b): moderasi berangkat dari keluhan terhadap ulasan tertentu, bukan antrean.
const STATUSES = ["TAMPIL", "DISEMBUNYIKAN"] as const
type VisibilityFilter = (typeof STATUSES)[number]
const OPTIONS = [
  { value: "TAMPIL", label: REVIEW_VISIBILITY_META.VISIBLE.label },
  { value: "DISEMBUNYIKAN", label: REVIEW_VISIBILITY_META.HIDDEN.label },
] as const satisfies readonly { value: VisibilityFilter; label: string }[]

// token-check-ignore: regex UUID, bukan kelas Tailwind
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Usulan D398 (H216): filter per jasa lewat `?jasa=<listing_id>` dari rincian ulasan, karena admin tidak punya
 * pencarian jasa (pencarian publik tidak menemukan jasa draf atau nonaktif). Nilai yang bukan UUID diabaikan.
 */
function useListingFilter() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const raw = params.get("jasa")
  const listingId = raw && UUID.test(raw) ? raw : null
  const go = (next: string | null) => {
    const query = new URLSearchParams(params)
    query.delete("halaman")
    if (next) query.set("jasa", next)
    else query.delete("jasa")
    const qs = query.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }
  return { listingId, setListing: go }
}

const visibilityOf = (r: AdminReview) => REVIEW_VISIBILITY_META[r.is_visible ? "VISIBLE" : "HIDDEN"]

/** /admin/ulasan (W7b, PRD Backend 4.3 admin reviews). Sheet dan dialog di dalam ResetOnLeave (D263, D284). */
export function ReviewsAdmin() {
  return (
    <ResetOnLeave>
      <ReviewsView />
    </ResetOnLeave>
  )
}

function ReviewsView() {
  const { status, page, href, setStatus } = useQueueParams(STATUSES, null)
  const { listingId, setListing } = useListingFilter()
  const visible = status === null ? null : status === "TAMPIL"
  const { data, error, isPending, refetch } = useAdminReviews(visible, listingId, page)
  const headingId = useId()
  // Judul jasa dari baris yang tampil; semuanya milik jasa yang sama saat filter aktif.
  const listingTitle = listingId ? (data?.data.find((r) => r.listing_id === listingId)?.listing_title ?? null) : null
  // Salinan baris terpilih: setelah disembunyikan, baris keluar dari filter Tampil, tapi Sheet tetap menampilkan hasilnya.
  const [selected, setSelected] = useState<AdminReview | null>(null)

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 id={headingId} tabIndex={-1} className="text-h1 font-bold text-balance outline-none">
          Ulasan
        </h1>
        <p className="text-sm text-muted-foreground">Ulasan pelanggan di seluruh jasa. Ulasan yang disembunyikan tidak dihitung di rating.</p>
      </div>
      <StatusFilter value={status} options={OPTIONS} onChange={setStatus} />
      {/* Tetap terpasang walau kosong: setelah chip terakhir dihapus, fokus pindah ke judul (DS 10). */}
      <ActiveFilters
        fallbackFocusId={headingId}
        items={listingId ? [{ key: "jasa", label: listingTitle ? `Jasa: ${listingTitle}` : "Jasa terpilih", onRemove: () => setListing(null) }] : []}
      />
      {isPending ? (
        <TableSkeleton label="Memuat ulasan" columns={6} />
      ) : !data ? (
        errorView(error, () => void refetch())
      ) : (data.meta?.total ?? data.data.length) === 0 ? (
        <EmptyState
          icon={Star}
          title={status === "DISEMBUNYIKAN" ? "Tidak ada ulasan yang disembunyikan" : listingId ? "Belum ada ulasan untuk jasa ini" : "Belum ada ulasan"}
          description={status === "DISEMBUNYIKAN" ? "Ulasan yang kamu sembunyikan tampil di sini." : "Ulasan dari pelanggan tampil di sini setelah pesanan selesai."}
          className="rounded-lg border border-dashed border-border"
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Table label="Daftar ulasan">
            <TableHeader>
              <TableRow>
                <TableHead>Dikirim</TableHead>
                <TableHead>Jasa</TableHead>
                <TableHead>Pelanggan</TableHead>
                <TableHead>Rating</TableHead>
                <TableHead>Komentar</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Aksi</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <When iso={r.created_at} />
                  </TableCell>
                  <TableCell className="min-w-40 font-medium whitespace-normal">{r.listing_title}</TableCell>
                  <TableCell className="min-w-32 whitespace-normal">{r.client_name}</TableCell>
                  <TableCell>
                    <RatingStars rating={r.rating} />
                  </TableCell>
                  <TableCell className="max-w-72 min-w-48 whitespace-normal">
                    {r.comment ? (
                      <span className="line-clamp-2 break-words">{r.comment}</span>
                    ) : (
                      <span className="text-muted-foreground">Tanpa komentar</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <EnumBadge meta={visibilityOf(r)} />
                  </TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" onClick={() => setSelected(r)}>
                      Periksa<span className="sr-only">{` ulasan ${r.client_name} untuk ${r.listing_title}`}</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination page={page} totalPages={pagesOf(data.meta?.total)} href={(p) => href({ page: p })} />
        </div>
      )}
      <ReviewSheet
        review={selected}
        onChange={setSelected}
        filtered={selected !== null && selected.listing_id === listingId}
        onFilterListing={(id) => {
          setSelected(null)
          setListing(id)
        }}
      />
    </div>
  )
}

function ReviewSheet({
  review: r,
  onChange,
  filtered,
  onFilterListing,
}: {
  review: AdminReview | null
  onChange: (r: AdminReview | null) => void
  /** Daftar sudah disaring ke jasa ulasan ini: tombol filter tidak perlu tampil. */
  filtered: boolean
  onFilterListing: (listingId: string) => void
}) {
  const setVisibility = useSetReviewVisibility()
  const [decision, setDecision] = useState<PendingDecision | null>(null)

  if (!r) return <Sheet open={false} />
  const busy = setVisibility.isPending

  const ask = () =>
    setDecision(
      r.is_visible
        ? {
            title: "Sembunyikan ulasan ini?",
            description: (
              <>
                <p>Ulasan ini tidak tampil di halaman jasa dan tidak dihitung di rating.</p>
                <p>Pelanggan tetap melihatnya di detail pesanan dengan penanda disembunyikan admin. Kamu bisa menampilkannya lagi kapan saja.</p>
              </>
            ),
            confirmLabel: "Sembunyikan",
            pendingLabel: "Menyembunyikan…",
            destructive: true,
            run: async () => {
              onChange(await setVisibility.mutateAsync([r.id, false]))
              toast.success("Ulasan disembunyikan")
            },
          }
        : {
            title: "Tampilkan ulasan ini?",
            description: <p>Ulasan ini tampil lagi di halaman jasa dan dihitung kembali di rating.</p>,
            confirmLabel: "Tampilkan",
            pendingLabel: "Menampilkan…",
            run: async () => {
              onChange(await setVisibility.mutateAsync([r.id, true]))
              toast.success("Ulasan ditampilkan lagi")
            },
          },
    )

  return (
    <>
      <Sheet open onOpenChange={(open) => !open && !busy && onChange(null)}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader className="pr-14">
            <SheetTitle>{`Ulasan untuk ${r.listing_title}`}</SheetTitle>
            <SheetDescription asChild>
              <div>
                <EnumBadge meta={visibilityOf(r)} />
              </div>
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto overscroll-contain px-4">
            <dl className="flex flex-col gap-4">
              <DetailRow label="Rating">
                <RatingStars rating={r.rating} />
              </DetailRow>
              <DetailRow label="Komentar">
                {r.comment ? (
                  <span className="block font-normal whitespace-pre-line">{r.comment}</span>
                ) : (
                  <span className="font-normal text-muted-foreground">Tanpa komentar</span>
                )}
              </DetailRow>
              <DetailRow label="Pelanggan">{r.client_name}</DetailRow>
              <DetailRow label="Nomor pesanan">
                <span className="tabular-nums" translate="no">
                  {r.order_number}
                </span>
              </DetailRow>
              <DetailRow label="Dikirim">{formatTanggalJam(r.created_at)}</DetailRow>
            </dl>
            {!filtered && (
              <Button variant="outline" size="sm" className="mt-4" disabled={busy} onClick={() => onFilterListing(r.listing_id)}>
                Hanya ulasan jasa ini
              </Button>
            )}
            <section aria-labelledby="balasan-penyedia" className="mt-6 flex flex-col gap-1 rounded-md bg-muted p-3">
              <h3 id="balasan-penyedia" className="text-sm font-semibold">
                Balasan penyedia
                {r.provider_replied_at && <span className="font-normal text-muted-foreground">{` · ${formatTanggalJam(r.provider_replied_at)}`}</span>}
              </h3>
              {r.provider_reply ? (
                <p className="text-sm break-words whitespace-pre-line">{r.provider_reply}</p>
              ) : (
                <p className="text-sm text-muted-foreground">Belum dibalas.</p>
              )}
            </section>
          </div>
          <SheetFooter className="border-t border-border sm:flex-row sm:justify-end">
            {r.is_visible ? (
              <Button variant="outline" size="sm" disabled={busy} onClick={ask}>
                Sembunyikan
              </Button>
            ) : (
              <Button size="sm" disabled={busy} onClick={ask}>
                Tampilkan
              </Button>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>
      <DecisionDialog decision={decision} onClose={() => setDecision(null)} />
    </>
  )
}
