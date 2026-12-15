import Link from "next/link"
import { PackageOpen } from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import { ListingCard, ListingCardSkeleton } from "@/components/shared/listing-card"
import { LISTING_ROW, LISTING_ROW_ITEM } from "@/components/shared/listing-row"
import { Button } from "@/components/ui/button"
import { SectionsError } from "@/features/beranda/components/sections-error"
import { searchListings } from "@/features/listings/api"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-error"
import { getErrorMessage } from "@/lib/error-messages"
import { visitorHeaders } from "@/lib/visitor-headers"
import type { ListingCard as ListingCardDto } from "@/types/api/listing"

/** Tanpa "Lihat semua": satu penyedia jarang punya lebih dari ini (usulan D431). */
const MAX_LISTINGS = 12

/**
 * Jasa satu penyedia sebagai kartu (usulan D431). GET /providers/:id hanya membawa id dan judul, jadi kartunya dari
 * GET /listings?provider_id= (D422). Dibaca terpisah, supaya galatnya tidak menjatuhkan profil.
 */
export async function ProviderListings({ providerId }: { providerId: string }) {
  // Di luar try: API runtime Next (headers) tidak boleh ditelan catch.
  const forwarded = await visitorHeaders()
  let listings: ListingCardDto[]
  try {
    listings = (await searchListings({ provider_id: providerId, sort: "popular", limit: MAX_LISTINGS }, forwarded)).data
  } catch (err) {
    return <SectionsError message={getErrorMessage(err instanceof ApiError ? err.code : null)} />
  }

  if (listings.length === 0) {
    return (
      <EmptyState
        icon={PackageOpen}
        title="Belum ada jasa yang tayang"
        description="Jasa dari penyedia ini akan tampil di sini."
        className="rounded-lg border border-border bg-card"
        action={
          <Button asChild variant="outline">
            <Link href="/cari">
              <ACTION_ICON.cari aria-hidden />
              Cari jasa lain
            </Link>
          </Button>
        }
      />
    )
  }
  return (
    <ul className={LISTING_ROW}>
      {listings.map((listing) => (
        <li key={listing.id} className={LISTING_ROW_ITEM}>
          <ListingCard listing={listing} />
        </li>
      ))}
    </ul>
  )
}

export function ProviderListingsSkeleton() {
  return (
    <div className={LISTING_ROW} aria-hidden>
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className={LISTING_ROW_ITEM}>
          <ListingCardSkeleton />
        </div>
      ))}
    </div>
  )
}
