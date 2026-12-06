"use client"

import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"
import { LISTING_STATUS_META } from "@/lib/enum-labels"
import type { ListingStatus } from "@/types/api/enums"

export interface ChecklistListing {
  id: string
  title: string
  status?: string
}

/**
 * Daftar centang jasa milik usaha: tinjau pelamar (D52), Atur jasa pekerja aktif, dan formulir lamaran.
 * Status selain Tayang disebut di bawah judul, karena pemetaan ke draf boleh tapi belum berarti dipesan.
 */
export function ListingChecklist({
  name,
  legend,
  listings,
  picked,
  onChange,
  describedBy,
  disabled,
  inputRef,
}: {
  name: string
  legend: string
  listings: readonly ChecklistListing[]
  picked: readonly string[]
  onChange: (next: string[]) => void
  describedBy?: string
  disabled?: boolean
  inputRef?: React.Ref<HTMLInputElement>
}) {
  return (
    <fieldset disabled={disabled} className="flex min-w-0 flex-col gap-2" aria-describedby={describedBy}>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <ChoiceList>
        {listings.map((listing, i) => {
          const status = listing.status as ListingStatus | undefined
          return (
            <ChoiceRow
              key={listing.id}
              type="checkbox"
              name={name}
              value={listing.id}
              inputRef={i === 0 ? inputRef : undefined}
              checked={picked.includes(listing.id)}
              onChange={(on) => onChange(on ? [...picked, listing.id] : picked.filter((id) => id !== listing.id))}
              title={listing.title}
              description={status && status !== "ACTIVE" && LISTING_STATUS_META[status] ? LISTING_STATUS_META[status].label : undefined}
            />
          )
        })}
      </ChoiceList>
    </fieldset>
  )
}
