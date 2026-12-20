"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { FormAlert } from "@/features/auth/components/form-alert"
import { useMyWorkers } from "@/features/orders/queries"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-error"
import { UNKNOWN_ERROR_MESSAGE } from "@/lib/error-messages"
import type { OwnerListing } from "@/types/api/listing"
import { putListingWorkers } from "../api"
import { useRegisterSave, useReportDirty } from "./unsaved-guard"

/** Pesan khusus bagian ini; pesan bawaan WORKER_NOT_ASSIGNABLE ditulis untuk konteks penugasan order. */
const WORKER_ERRORS: Record<string, string> = {
  WORKER_NOT_ASSIGNABLE: "Ada pekerja yang sudah tidak aktif di usahamu. Muat ulang halaman, lalu pilih lagi.",
  LISTING_HAS_NO_WORKER: "Jasa yang sedang tayang harus punya minimal satu pekerja. Pilih minimal satu, atau nonaktifkan jasanya dulu.",
}

/**
 * Pekerja yang bisa mengerjakan jasa ini (PRD Frontend 5.9 bagian 7). Pemetaan dari sisi jasa (D93) hanya
 * mengganti pekerja ACTIVE; centang pelamar tetap. Pemetaan dari sisi pekerja ada di Kelola pekerja (W4c).
 */
export function WorkersSection({ listing, onSaved }: { listing: OwnerListing; onSaved: (listing: OwnerListing) => Promise<void> }) {
  const id = useId()
  const workers = useMyWorkers(true)
  const initial = useMemo(() => listing.workers.map((w) => w.id).sort(), [listing.workers])
  const [picked, setPicked] = useState<string[]>(initial)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const formErrorRef = useRef<HTMLDivElement>(null)
  const dirty = JSON.stringify([...picked].sort()) !== JSON.stringify(initial)
  useReportDirty("pekerja", dirty)
  useRegisterSave("pekerja", () => save())

  useEffect(() => {
    if (formError) formErrorRef.current?.focus()
  }, [formError])

  if (workers.isPending) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true" aria-label="Memuat pekerja">
        <Skeleton className="h-14 w-full rounded-lg" />
        <Skeleton className="h-14 w-full rounded-lg" />
      </div>
    )
  }
  if (workers.isError) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">Daftar pekerja gagal dimuat.</p>
        <Button icon={ACTION_ICON.ulangi} type="button" variant="outline" size="sm" onClick={() => void workers.refetch()}>
          Coba lagi
        </Button>
      </div>
    )
  }

  /** true kalau tersimpan atau tidak ada yang perlu disimpan; dipakai tombol Simpan dan "Simpan dan lanjut". */
  async function save(): Promise<boolean> {
    setFormError(null)
    if (!dirty) {
      toast("Belum ada perubahan untuk disimpan.")
      return true
    }
    setSaving(true)
    try {
      await onSaved(await putListingWorkers(listing.id, picked))
      toast.success("Pekerja jasa ini disimpan.")
      return true
    } catch (error) {
      setFormError(error instanceof ApiError ? (WORKER_ERRORS[error.code ?? ""] ?? error.message) : UNKNOWN_ERROR_MESSAGE)
      return false
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
      noValidate
      aria-label="Pekerja jasa ini"
      className="flex flex-col gap-4"
    >
      {formError && (
        <FormAlert tone="destructive" id={`${id}-form`} ref={formErrorRef}>
          {formError}
        </FormAlert>
      )}
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="sr-only">Pekerja yang bisa mengerjakan jasa ini</legend>
        <ChoiceList>
          {workers.data.map((worker) => (
            <ChoiceRow
              key={worker.id}
              type="checkbox"
              name="pekerja"
              value={worker.id}
              checked={picked.includes(worker.id)}
              onChange={(on) => setPicked((current) => (on ? [...current, worker.id] : current.filter((w) => w !== worker.id)))}
              title={worker.is_owner ? `${worker.display_name} (kamu)` : worker.display_name}
              description={worker.accepts_assignments ? undefined : "Belum menerima penugasan. Atur di Kelola pekerja."}
            />
          ))}
        </ChoiceList>
      </fieldset>
      <div className="flex flex-col sm:flex-row">
        <Button icon={ACTION_ICON.simpan} type="submit" size="lg" loading={saving}>
          {saving ? "Menyimpan…" : "Simpan pekerja"}
        </Button>
      </div>
    </form>
  )
}
