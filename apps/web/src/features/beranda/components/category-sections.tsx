import Link from "next/link"
import { connection } from "next/server"
import { PackageOpen, type LucideIcon } from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import { LINK_CLASS } from "@/components/shared/link-class"
import { ListingCard, ListingCardSkeleton } from "@/components/shared/listing-card"
import { LISTING_ROW, LISTING_ROW_ITEM } from "@/components/shared/listing-row"
import { Reveal } from "@/components/shared/reveal"
import { Skeleton } from "@/components/ui/skeleton"
import { ApiError } from "@/lib/api-client"
import { getCategoryIcon } from "@/lib/category-icons"
import { getErrorMessage } from "@/lib/error-messages"
import { cn } from "@/lib/utils"
import { getBerandaCatalog } from "../catalog"
import { CARDS_PER_SECTION, sectionHref, type CategorySection } from "../sections"
import { SectionsError } from "./sections-error"

// Usulan D412: jasa per kategori menggantikan "Jasa populer".

export async function CategorySections() {
  // Render saat request, bukan saat next build: build tidak butuh API hidup. Cache bersama tetap berlaku (D413).
  await connection()
  let sections: CategorySection[]
  try {
    sections = await getBerandaCatalog()
  } catch (err) {
    return <SectionsError message={getErrorMessage(err instanceof ApiError ? err.code : null)} />
  }

  if (sections.length === 0) {
    return <EmptyState icon={PackageOpen} title="Belum ada jasa" description="Jasa yang sudah tayang akan tampil di sini." />
  }
  // Ikon dipilih di sini dan diteruskan sebagai prop, bukan dibuat di dalam Section (lint react-hooks/static-components).
  return sections.map((section) => <Section key={section.id} section={section} icon={getCategoryIcon(section.icon_name)} />)
}

function Section({ section, icon: Icon }: { section: CategorySection; icon: LucideIcon }) {
  const headingId = `kategori-${section.id}`
  return (
    <Reveal>
      <section aria-labelledby={headingId} className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id={headingId} className="flex items-center gap-2.5 text-h2 font-semibold">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-neutral-subtle-foreground">
              <Icon aria-hidden className="size-5" />
            </span>
            {section.name}
          </h2>
          <Link href={sectionHref(section.id)} className={cn(LINK_CLASS, "-my-3 shrink-0 py-3 text-sm")}>
            Lihat semua<span className="sr-only"> jasa {section.name}</span>
          </Link>
        </div>
        <ul className={LISTING_ROW}>
          {section.listings.map((listing) => (
            <li key={listing.id} className={LISTING_ROW_ITEM}>
              <ListingCard listing={listing} />
            </li>
          ))}
        </ul>
      </section>
    </Reveal>
  )
}

/** Kerangka dua bagian dengan bentuk yang sama (judul, tautan, satu baris kartu). Di bawah lipatan pertama. */
export function CategorySectionsSkeleton() {
  return Array.from({ length: 2 }, (_, s) => (
    <div key={s} aria-hidden className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Skeleton className="size-9 rounded-md" />
          <Skeleton className="h-7 w-40" />
        </div>
        <Skeleton className="h-5 w-20" />
      </div>
      <div className={LISTING_ROW}>
        {Array.from({ length: CARDS_PER_SECTION }, (_, i) => (
          <div key={i} className={LISTING_ROW_ITEM}>
            <ListingCardSkeleton />
          </div>
        ))}
      </div>
    </div>
  ))
}
