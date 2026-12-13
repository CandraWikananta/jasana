"use client"

import { useEffect, useId, useRef, useState } from "react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { FormAlert } from "@/features/auth/components/form-alert"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-error"
import { getWorkforceErrorMessage, UNKNOWN_ERROR_MESSAGE } from "@/lib/error-messages"
import { formatAngka } from "@/lib/format"
import { formatTanggal } from "@/lib/time"
import type { ProviderWorker } from "@/types/api/provider"
import { useApproveWorker, useRejectWorker } from "../queries"
import { REJECT_REASON_MAX } from "../schemas"
import { ListingChecklist, type ChecklistListing } from "./listing-checklist"

export type ListingsState = "loading" | "error" | "ready"

/**
 * Tinjau satu pelamar (PRD Frontend 5.10 tab Pelamar). Centangan pelamar hanya usulan; pemilik boleh menambah
 * atau mencoret, dan yang tercentang saat Setujui jadi pemetaan final (D52).
 */
export function ApplicantSheet({
  applicant,
  listings,
  listingsState,
  onRetryListings,
  onClose,
}: {
  applicant: ProviderWorker | null
  listings: readonly ChecklistListing[]
  listingsState: ListingsState
  onRetryListings: () => void
  onClose: () => void
}) {
  if (!applicant) return <Sheet open={false} />
  // Kunci per pelamar: centangan dan galat dari pelamar sebelumnya tidak terbawa.
  return (
    <ApplicantReview
      key={applicant.id}
      applicant={applicant}
      listings={listings}
      listingsState={listingsState}
      onRetryListings={onRetryListings}
      onClose={onClose}
    />
  )
}

function ApplicantReview({
  applicant,
  listings,
  listingsState,
  onRetryListings,
  onClose,
}: {
  applicant: ProviderWorker
  listings: readonly ChecklistListing[]
  listingsState: ListingsState
  onRetryListings: () => void
  onClose: () => void
}) {
  const id = useId()
  const approve = useApproveWorker()
  const [picked, setPicked] = useState<string[]>(() => applicant.listings.map((l) => l.id))
  const [failure, setFailure] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState(false)
  const failureRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (failure) failureRef.current?.focus()
  }, [failure])

  // Jasa pilihan pelamar yang tidak ada di daftar (lebih dari 100 jasa) tetap tampil supaya bisa dicoret.
  const options: ChecklistListing[] = [...listings, ...applicant.listings.filter((l) => !listings.some((o) => o.id === l.id))]
  const busy = approve.isPending

  async function confirmApprove() {
    setFailure(null)
    try {
      await approve.mutateAsync({ id: applicant.id, listingIds: picked })
      toast.success(`${applicant.display_name} sekarang pekerja aktif.`)
      onClose()
    } catch (err) {
      setFailure(err instanceof ApiError ? getWorkforceErrorMessage(err.code, "approve") : UNKNOWN_ERROR_MESSAGE)
    }
  }

  return (
    <>
      <Sheet open onOpenChange={(open) => !open && !busy && onClose()}>
        <SheetContent className="w-full sm:max-w-lg">
          <SheetHeader className="pr-14">
            <SheetTitle className="break-words">{applicant.display_name}</SheetTitle>
            <SheetDescription>
              Melamar {formatTanggal(applicant.created_at)}
              {applicant.user.full_name !== applicant.display_name && ` · Nama akun ${applicant.user.full_name}`}
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-4 pb-4">
            {failure && (
              <FormAlert tone="destructive" ref={failureRef}>
                {failure}
              </FormAlert>
            )}
            <section className="flex flex-col gap-1.5" aria-labelledby={`${id}-pengalaman`}>
              <h3 id={`${id}-pengalaman`} className="text-sm font-medium">
                Pengalaman
              </h3>
              {/* Konten pengguna dirender sebagai teks (jebakan 14). */}
              <p className="text-base break-words whitespace-pre-line text-pretty">
                {applicant.experience_note ?? <span className="text-muted-foreground">Pelamar tidak menulis pengalaman.</span>}
              </p>
            </section>
            {listingsState === "loading" ? (
              <div className="flex flex-col gap-2" aria-busy="true" aria-label="Memuat jasa">
                <Skeleton className="h-14 w-full rounded-lg" />
                <Skeleton className="h-14 w-full rounded-lg" />
              </div>
            ) : listingsState === "error" ? (
              <div className="flex flex-col items-start gap-2">
                <p className="text-sm text-muted-foreground">Daftar jasa gagal dimuat.</p>
                <Button icon={ACTION_ICON.ulangi} variant="outline" size="sm" onClick={onRetryListings}>
                  Coba lagi
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <ListingChecklist
                  name="jasa-pelamar"
                  legend="Jasa yang akan dikerjakan"
                  describedBy={`${id}-hint`}
                  listings={options}
                  picked={picked}
                  onChange={setPicked}
                  disabled={busy}
                />
                <p id={`${id}-hint`} className="text-sm text-muted-foreground">
                  {picked.length === 0
                    ? "Tanpa jasa, pekerja ini belum bisa ditugaskan sampai kamu memetakannya."
                    : "Centangan awal dari pelamar. Kamu boleh menambah atau mencoret sebelum menyetujui."}
                </p>
              </div>
            )}
          </div>
          <SheetFooter className="flex-row flex-wrap justify-end border-t border-border">
            <Button icon={ACTION_ICON.tolak} variant="outline" disabled={busy} onClick={() => setRejecting(true)}>
              Tolak
            </Button>
            <Button icon={ACTION_ICON.setujui} loading={busy} disabled={listingsState !== "ready"} onClick={() => void confirmApprove()}>
              {busy ? "Menyetujui…" : "Setujui"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      <RejectDialog
        applicant={applicant}
        open={rejecting}
        onOpenChange={setRejecting}
        onRejected={() => {
          setRejecting(false)
          onClose()
        }}
      />
    </>
  )
}

/** Tolak dengan alasan opsional. Alasan hanya dikirim lewat email ke pelamar (rejectWorkerSchema). */
function RejectDialog({
  applicant,
  open,
  onOpenChange,
  onRejected,
}: {
  applicant: ProviderWorker
  open: boolean
  onOpenChange: (open: boolean) => void
  onRejected: () => void
}) {
  const id = useId()
  const reject = useRejectWorker()
  const [reason, setReason] = useState("")
  const [failure, setFailure] = useState<string | null>(null)
  const failureRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (failure) failureRef.current?.focus()
  }, [failure])

  async function confirm() {
    setFailure(null)
    try {
      await reject.mutateAsync({ id: applicant.id, reason })
      toast.success(`Lamaran ${applicant.display_name} ditolak.`)
      onRejected()
    } catch (err) {
      setFailure(err instanceof ApiError ? getWorkforceErrorMessage(err.code, "reject") : UNKNOWN_ERROR_MESSAGE)
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (reject.isPending) return
        if (!next) {
          setFailure(null)
          setReason("")
        }
        onOpenChange(next)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Tolak lamaran {applicant.display_name}?</AlertDialogTitle>
          <AlertDialogDescription>Pelamar diberi tahu lewat email dan boleh melamar lagi nanti.</AlertDialogDescription>
        </AlertDialogHeader>
        {failure && (
          <FormAlert tone="destructive" ref={failureRef}>
            {failure}
          </FormAlert>
        )}
        <div className="flex flex-col gap-2">
          <Label htmlFor={id}>Alasan (opsional)</Label>
          <Textarea
            id={id}
            name="alasan"
            rows={3}
            autoComplete="off"
            maxLength={REJECT_REASON_MAX}
            value={reason}
            disabled={reject.isPending}
            aria-describedby={`${id}-hint`}
            onChange={(e) => setReason(e.target.value)}
          />
          <p id={`${id}-hint`} className="text-xs text-muted-foreground tabular-nums">
            Ikut dikirim di email. {formatAngka(reason.length)}/{formatAngka(REJECT_REASON_MAX)}
          </p>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={reject.isPending}>Kembali</AlertDialogCancel>
          <Button icon={ACTION_ICON.tolak} variant="destructive" loading={reject.isPending} onClick={() => void confirm()}>
            {reject.isPending ? "Menolak…" : "Tolak lamaran"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
