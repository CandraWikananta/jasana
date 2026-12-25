"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { ChevronLeft, ChevronRight, MapPin, SearchX, SlidersHorizontal, X } from "lucide-react"
import { ActiveFilters, type ActiveFilterItem } from "@/components/shared/active-filters"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { FilterChip } from "@/components/shared/filter-chip"
import { ListingCard, ListingCardSkeleton } from "@/components/shared/listing-card"
import { Reveal } from "@/components/shared/reveal"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { useCategories } from "@/features/catalog/queries"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-client"
import { getCategoryIcon } from "@/lib/category-icons"
import { getErrorMessage } from "@/lib/error-messages"
import { useClampPage } from "@/lib/use-clamp-page"
import { SORT_LABEL } from "@/lib/enum-labels"
import { BOOKING_MODE_META } from "@/lib/order-status"
import type { SearchListingsParams, SearchSort } from "@/types/api/listing"
import { useListingSearch } from "../queries"
import { parseSearchParams, SEARCH_PAGE_SIZE } from "../search-params"

type Patch = Record<string, string | null>
type GeoState = "idle" | "locating" | "failed"

// PRD 5.1: seluruh state filter di query URL, supaya bisa dibagikan dan tombol kembali bekerja.
export function SearchPage() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const params = parseSearchParams(searchParams)
  const search = useListingSearch(params)
  const categories = useCategories()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [geo, setGeo] = useState<GeoState>("idle")

  function update(patch: Patch) {
    const next = new URLSearchParams(searchParams)
    // Filter berubah berarti daftar berubah, jadi kembali ke halaman pertama kecuali yang diubah halamannya.
    if (!("page" in patch)) next.delete("page")
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) next.delete(key)
      else next.set(key, value)
    }
    const qs = next.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: "page" in patch })
  }

  // Kata kunci bukan filter: punya tombol hapusnya sendiri, jadi dipertahankan.
  function clearFilters() {
    router.push(params.q ? `${pathname}?${new URLSearchParams({ q: params.q })}` : pathname)
  }

  function locate() {
    if (!("geolocation" in navigator)) return setGeo("failed")
    setGeo("locating")
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeo("idle")
        // sort dikosongkan: dengan lokasi, urutan bawaan server adalah jarak.
        update({ lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6), sort: null })
      },
      // Ditolak, timeout, atau tidak tersedia: pencarian jalan terus tanpa jarak.
      () => setGeo("failed"),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    )
  }

  const total = search.data?.meta?.total ?? 0
  const page = params.page ?? 1
  const pageCount = Math.max(1, Math.ceil(total / SEARCH_PAGE_SIZE))
  // Usulan D391: ?page= di atas jumlah halaman dialihkan ke halaman terakhir, bukan "Tidak ada jasa yang cocok".
  // Hanya setelah hasil ada dan total di atas nol; total 0 tetap EmptyState biasa.
  useClampPage(page, search.data && total > 0 ? pageCount : null, (target) => {
    const next = new URLSearchParams(searchParams)
    if (target > 1) next.set("page", String(target))
    else next.delete("page")
    const qs = next.toString()
    return qs ? `${pathname}?${qs}` : pathname
  })
  // Hanya isi panel filter; urutan ada di baris judul.
  const activeCount = [params.category_id, params.booking_mode, params.available_now, params.lat].filter(
    (v) => v !== undefined,
  ).length
  const categoryName = categories.data?.data.find((c) => c.id === params.category_id)?.name
  const title = params.q ? `Hasil untuk “${params.q}”` : (categoryName ?? "Semua jasa")

  // D253: satu chip per filter aktif. Kata kunci tidak ikut, karena punya tombol hapusnya sendiri.
  const activeFilters: ActiveFilterItem[] = []
  if (params.lat !== undefined)
    activeFilters.push({
      key: "lokasi",
      label: "Dekat lokasimu",
      onRemove: () => update({ lat: null, lng: null, ...(params.sort === "distance" ? { sort: null } : {}) }),
    })
  if (params.category_id)
    activeFilters.push({ key: "kategori", label: categoryName ?? "Kategori", onRemove: () => update({ category_id: null }) })
  if (params.booking_mode)
    activeFilters.push({
      key: "mode",
      label: `Mode ${BOOKING_MODE_META[params.booking_mode].label}`,
      onRemove: () => update({ booking_mode: null }),
    })
  if (params.available_now)
    activeFilters.push({ key: "sekarang", label: "Bisa datang sekarang", onRemove: () => update({ available_now: null }) })

  const panel = (
    <FilterPanel
      params={params}
      geo={geo}
      activeCount={activeCount}
      onLocate={locate}
      onChange={update}
      onClear={clearFilters}
    />
  )

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 id="judul-hasil" tabIndex={-1} className="text-h1 font-bold break-words outline-none">
            {title}
          </h1>
          <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
            {search.isPending ? "Mencari jasa…" : search.isSuccess ? `${total} jasa` : ""}
          </p>
        </div>
        {/* HP: Filter dan Urutan berbagi satu baris; Hapus kata kunci di baris berikutnya kalau ada. */}
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Button variant="outline" className="flex-1 sm:flex-none lg:hidden" onClick={() => setSheetOpen(true)}>
            <SlidersHorizontal aria-hidden />
            Filter{activeCount > 0 && ` (${activeCount})`}
          </Button>
          <SortSelect params={params} onChange={update} />
          {/* -ml-5 meluruskan ikon dengan tepi kiri konten (padding px-5 tombol ghost md). */}
          {params.q && (
            <Button variant="ghost" className="-ml-5 sm:order-first sm:ml-0" onClick={() => update({ q: null })}>
              <X aria-hidden />
              Hapus kata kunci
            </Button>
          )}
        </div>
      </div>

      <ActiveFilters items={activeFilters} fallbackFocusId="judul-hasil" />

      <div className="grid gap-8 lg:grid-cols-4">
        <aside aria-label="Filter" className="hidden lg:block">
          <div className="sticky top-24">{panel}</div>
        </aside>

        <section aria-labelledby="judul-daftar-hasil" className="flex min-w-0 flex-col gap-4 lg:col-span-3">
          {/* Menyambung h1 ke h3 kartu, karena judul panel Filter tersembunyi di bawah lg. */}
          <h2 id="judul-daftar-hasil" className="sr-only">
            Hasil pencarian
          </h2>
          {search.isPending ? (
            <ResultSkeleton />
          ) : search.isError ? (
            <ErrorState
              message={search.error instanceof ApiError ? search.error.message : getErrorMessage(null)}
              onRetry={() => search.refetch()}
            />
          ) : search.data.data.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title="Tidak ada jasa yang cocok"
              description="Coba longgarkan filter, atau ceritakan kebutuhanmu ke Asisten Jasana."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {/* Hapus kata kunci sudah ada di baris judul, jadi tidak diulang di sini. */}
                  {activeCount > 0 && (
                    <Button variant="outline" onClick={clearFilters}>
                      Hapus semua filter
                    </Button>
                  )}
                  <Button asChild variant={activeCount > 0 ? "ghost" : "outline"}>
                    {/* Kata kunci yang tidak membuahkan hasil jadi awal pertanyaan; tidak dikirim otomatis (D268). */}
                    <Link href={params.q ? `/asisten?isi=${encodeURIComponent(params.q)}` : "/asisten"}>Tanya Asisten</Link>
                  </Button>
                </div>
              }
            />
          ) : (
            <>
              <ResultGrid>
                {/* Usulan D406: kartu di bawah lipatan muncul saat digulir; `grid` supaya kartu tetap setinggi baris,
                    dan grid-cols-1 supaya nama panjang terpotong, bukan melebarkan halaman (WCAG 1.4.10). */}
                {search.data.data.map((l, i) => (
                  <Reveal key={l.id} className="grid grid-cols-1">
                    <ListingCard listing={l} eager={i < 3} variant="compact" />
                  </Reveal>
                ))}
              </ResultGrid>
              {pageCount > 1 && (
                <nav aria-label={`Halaman ${page} dari ${pageCount}`} className="flex items-center justify-between gap-2 pt-2">
                  <Button variant="outline" className={PAGER_BUTTON} disabled={page <= 1} onClick={() => update({ page: page > 2 ? String(page - 1) : null })}>
                    <ChevronLeft aria-hidden />
                    Sebelumnya
                  </Button>
                  <span className="text-sm whitespace-nowrap text-muted-foreground tabular-nums">
                    {page} / {pageCount}
                  </span>
                  <Button variant="outline" className={PAGER_BUTTON} disabled={page >= pageCount} onClick={() => update({ page: String(page + 1) })}>
                    Berikutnya
                    <ChevronRight aria-hidden />
                  </Button>
                </nav>
              )}
            </>
          )}
        </section>
      </div>

      {/* HP: panel yang sama di Sheet bawah (PRD 5.1). Filter langsung berlaku, tombol bawah hanya menutup. */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" aria-describedby={undefined} className="lg:hidden">
          <SheetHeader className="pb-0">
            <SheetTitle>Filter</SheetTitle>
          </SheetHeader>
          <div className="overflow-y-auto overscroll-contain px-4">{panel}</div>
          <SheetFooter className="border-t border-border">
            <Button size="lg" className="w-full" onClick={() => setSheetOpen(false)}>
              {search.isSuccess ? `Lihat ${total} jasa` : "Lihat hasil"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  )
}

// Di layar 320 px dua tombol dan nomor halaman tidak muat berdampingan: padding dikecilkan, lalu panahnya disembunyikan.
const PAGER_BUTTON = "px-3 max-[360px]:[&_svg]:hidden sm:px-5"

// D254: lebar daftar (bukan lebar layar) yang menentukan bentuk kartu dan jumlah kolom. Di bawah @xl satu kolom kartu
// compact; @xl dua kolom kartu biasa; @3xl tiga kolom (1280 px dengan kolom filter).
function ResultGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="@container">
      <div className="grid gap-3 @xl:grid-cols-2 @xl:gap-4 @3xl:grid-cols-3">{children}</div>
    </div>
  )
}

function ResultSkeleton() {
  return (
    <ResultGrid>
      {Array.from({ length: 6 }, (_, i) => (
        <ListingCardSkeleton key={i} variant="compact" />
      ))}
    </ResultGrid>
  )
}

function SortSelect({ params, onChange }: { params: SearchListingsParams; onChange: (patch: Patch) => void }) {
  const located = params.lat !== undefined
  // Tanpa sort di URL, tampilkan urutan bawaan server: jarak kalau ada lokasi, selain itu rating.
  const sortValue: SearchSort = params.sort ?? (located ? "distance" : "rating")
  const sortOptions = (Object.keys(SORT_LABEL) as SearchSort[]).filter((s) => s !== "distance" || located)
  return (
    <Select value={sortValue} onValueChange={(v) => onChange({ sort: v })}>
      <SelectTrigger aria-label="Urutkan hasil" className="flex-1 sm:w-44 sm:flex-none">
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {sortOptions.map((s) => (
          <SelectItem key={s} value={s}>
            {SORT_LABEL[s]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function FilterPanel({
  params,
  geo,
  activeCount,
  onLocate,
  onChange,
  onClear,
}: {
  params: SearchListingsParams
  geo: GeoState
  activeCount: number
  onLocate: () => void
  onChange: (patch: Patch) => void
  onClear: () => void
}) {
  const categories = useCategories()
  const located = params.lat !== undefined

  return (
    <div className="flex flex-col gap-6 pb-2">
      {activeCount > 0 && (
        <Button variant="ghost" className="-ml-5 self-start" onClick={onClear}>
          <X aria-hidden />
          Hapus semua filter
        </Button>
      )}

      <FilterGroup title="Lokasi">
        {located ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-sm">
              <MapPin aria-hidden className="size-4 text-brand-strong" />
              Memakai lokasimu
            </span>
            <Button
              variant="ghost"
             
              onClick={() => onChange({ lat: null, lng: null, ...(params.sort === "distance" ? { sort: null } : {}) })}
            >
              Hapus lokasi
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <Button icon={ACTION_ICON.pakaiLokasi} variant="outline" className="w-full" loading={geo === "locating"} onClick={onLocate}>
              Pakai lokasiku
            </Button>
            {geo === "failed" ? (
              <p role="status" className="text-sm text-muted-foreground">
                Lokasimu belum terbaca. Hasil tetap tampil tanpa jarak.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">Untuk melihat jarak dan mengurutkan dari yang terdekat.</p>
            )}
          </div>
        )}
      </FilterGroup>

      <FilterGroup title="Kategori">
        {categories.isPending ? (
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-11 w-24 rounded-md" />
            ))}
          </div>
        ) : categories.isError ? (
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            Kategori gagal dimuat.
            <Button icon={ACTION_ICON.ulangi} variant="ghost" onClick={() => categories.refetch()}>
              Coba lagi
            </Button>
          </div>
        ) : (
          <div role="group" aria-label="Kategori" className="flex flex-wrap gap-2">
            <FilterChip label="Semua" active={!params.category_id} onClick={() => onChange({ category_id: null })} />
            {categories.data.data.map((c) => (
              <FilterChip
                key={c.id}
                label={c.name}
                icon={getCategoryIcon(c.icon_name)}
                active={params.category_id === c.id}
                onClick={() => onChange({ category_id: c.id })}
              />
            ))}
          </div>
        )}
      </FilterGroup>

      <FilterGroup title="Mode">
        <div role="group" aria-label="Mode" className="flex flex-wrap gap-2">
          <FilterChip label="Semua" active={!params.booking_mode} onClick={() => onChange({ booking_mode: null })} />
          {(["SCHEDULED", "AVAILABLE_NOW"] as const).map((m) => (
            <FilterChip
              key={m}
              label={BOOKING_MODE_META[m].label}
              active={params.booking_mode === m}
              onClick={() => onChange({ booking_mode: m })}
            />
          ))}
        </div>
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
          <span className="flex flex-col">
            <span className="text-base font-medium">Bisa datang sekarang</span>
            <span className="text-sm text-muted-foreground">Ada pekerja yang sedang siap menerima pesanan.</span>
          </span>
          <Switch
            checked={params.available_now === true}
            onCheckedChange={(on) => onChange({ available_now: on ? "true" : null })}
          />
        </label>
      </FilterGroup>
    </div>
  )
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </div>
  )
}
