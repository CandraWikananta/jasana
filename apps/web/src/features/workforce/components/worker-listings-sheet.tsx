"use client"

import { useEffect, useId, useRef, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { FormAlert } from "@/features/auth/components/form-alert"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-error"
import { getWorkforceErrorMessage, UNKNOWN_ERROR_MESSAGE } from "@/lib/error-messages"
import type { ProviderWorker } from "@/types/api/provider"
import { strandedListingTitles } from "../logic"
import { usePutWorkerListings } from "../queries"
import type { ListingsState } from "./applicant-sheet"
import { ListingChecklist, type ChecklistListing } from "./listing-checklist"

/**
 * Atur jasa satu pekerja aktif (PRD Frontend 5.10, pemetaan dari sisi pekerja). Padanan bagian "Pekerja" di
 * editor jasa (D93): keduanya menulis worker_listings yang sama, jadi daftar di sana ikut diperbarui.
 */
export function WorkerListingsSheet({
  worker,
  listings,
  listingsState,
  onRetryListings,
  onClose,
}: {
  worker: ProviderWorker | null
  listings: readonly ChecklistListing[]
  listingsState: ListingsState
  onRetryListings: () => void
  onClose: () => void
}) {
  if (!worker) return <Sheet open={false} />
  return (
    <MappingForm
      key={worker.id}
      worker={worker}
      listings={listings}
      listingsState={listingsState}
      onRetryListings={onRetryListings}
      onClose={onClose}
    />
  )
}

function MappingForm({
  worker,
  listings,
  listingsState,
  onRetryListings,
  onClose,
}: {
  worker: ProviderWorker
  listings: readonly ChecklistListing[]
  listingsState: ListingsState
  onRetryListings: () => void
  onClose: () => void
}) {
  const id = useId()
  const save = usePutWorkerListings()
  const initial = worker.listings.map((l) => l.id)
  const [picked, setPicked] = useState<string[]>(initial)
  const [failure, setFailure] = useState<string | null>(null)
  const failureRef = useRef<HTMLDivElement>(null)
  const dirty = JSON.stringify([...picked].sort()) !== JSON.stringify([...initial].sort())
  const options: ChecklistListing[] = [...listings, ...worker.listings.filter((l) => !listings.some((o) => o.id === l.id))]

  useEffect(() => {
    if (failure) failureRef.current?.focus()
  }, [failure])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFailure(null)
    if (!dirty) {
      onClose()
      return
    }
    try {
      await save.mutateAsync({ id: worker.id, listingIds: picked })
      toast.success(`Jasa ${worker.display_name} disimpan.`)
      onClose()
    } catch (err) {
      if (!(err instanceof ApiError)) return setFailure(UNKNOWN_ERROR_MESSAGE)
      const titles = strandedListingTitles(err, options)
      const base = getWorkforceErrorMessage(err.code, "listings")
      setFailure(titles.length > 0 ? `${base} Jasa: ${titles.join(", ")}.` : base)
    }
  }

  return (
    <Sheet open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <SheetContent className="w-full sm:max-w-lg">
        <SheetHeader className="pr-14">
          <SheetTitle className="break-words">Jasa {worker.display_name}</SheetTitle>
          <SheetDescription>Pekerja hanya bisa ditugaskan ke pesanan untuk jasa yang dicentang.</SheetDescription>
        </SheetHeader>
        <form id={`${id}-form`} onSubmit={(e) => void submit(e)} noValidate className="flex flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pb-4">
          {failure && (
            <FormAlert tone="destructive" ref={failureRef}>
              {failure}
            </FormAlert>
          )}
          {listingsState === "loading" ? (
            <div className="flex flex-col gap-2" aria-busy="true" aria-label="Memuat jasa">
              <Skeleton className="h-14 w-full rounded-lg" />
              <Skeleton className="h-14 w-full rounded-lg" />
            </div>
          ) : listingsState === "error" ? (
            <div className="flex flex-col items-start gap-2">
              <p className="text-sm text-muted-foreground">Daftar jasa gagal dimuat.</p>
              <Button icon={ACTION_ICON.ulangi} type="button" variant="outline" size="sm" onClick={onRetryListings}>
                Coba lagi
              </Button>
            </div>
          ) : options.length === 0 ? (
            <p className="text-sm text-muted-foreground">Usahamu belum punya jasa. Buat jasa dulu di Jasa saya.</p>
          ) : (
            <ListingChecklist
              name="jasa-pekerja"
              legend="Jasa yang bisa dikerjakan"
              listings={options}
              picked={picked}
              onChange={setPicked}
              disabled={save.isPending}
            />
          )}
        </form>
        <SheetFooter className="flex-row flex-wrap justify-end border-t border-border">
          <Button variant="outline" disabled={save.isPending} onClick={onClose}>
            Batal
          </Button>
          {/* Tombol kirim punya key sendiri (pelajaran W7b: tombol yang berganti peran dipakai ulang React). */}
          <Button icon={ACTION_ICON.simpan} key="simpan" type="submit" form={`${id}-form`} loading={save.isPending} disabled={listingsState !== "ready"}>
            {save.isPending ? "Menyimpan…" : "Simpan jasa"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
