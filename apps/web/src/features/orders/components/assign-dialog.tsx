"use client"

import Link from "next/link"
import { useEffect, useId, useRef, useState } from "react"
import { ErrorState } from "@/components/shared/error-state"
import { LINK_CLASS } from "@/components/shared/link-class"
import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { FormAlert } from "@/features/auth/components/form-alert"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import { formatJarak } from "@/lib/format"
import type { OrderDetail } from "@/types/api/order"
import { assignFailure, assigneeCandidates, crewCandidates, offerCandidates, type Candidate } from "../order-candidates"
import { useAcceptOrder, useChangeAssignment, useMyWorkers, useOrderOffers, useSetCrew } from "../queries"
import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"

/** Satu dialog untuk tiga operasi penugasan pemilik (Matriks 2.1 dan 4). */
export type AssignMode = "accept" | "reassign" | "crew"

const COPY: Record<AssignMode, { title: string; submit: string; pending: string; done: string }> = {
  accept: { title: "Terima pesanan", submit: "Terima pesanan", pending: "Menerima…", done: "Pesanan diterima" },
  reassign: { title: "Ganti penanggung jawab", submit: "Ganti penanggung jawab", pending: "Mengganti…", done: "Penanggung jawab diganti" },
  crew: { title: "Atur pendamping", submit: "Simpan pendamping", pending: "Menyimpan…", done: "Pendamping disimpan" },
}

/**
 * Dialog pilih pekerja. Kandidat Terjadwal dan pengganti dari pekerja ACTIVE yang terpetakan (PRD 12.1
 * no. 7, tanpa endpoint kandidat); Sekarang hanya dari penerima tawaran yang masih terbuka (D70, D301).
 * Bentrok jadwal tidak disaring: server menolak, dialog tetap terbuka dan meminta pekerja lain
 * (Matriks 6). Pendamping hanya Terjadwal dan hanya BUSINESS (D69); INDIVIDUAL tidak membuka dialog ini.
 */
export function AssignDialog({
  order,
  mode,
  open,
  onOpenChange,
  onDone,
  onStale,
}: {
  order: OrderDetail
  mode: AssignMode
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: (message: string) => void
  /** Order sudah berubah di server (409 selain pilihan pekerja, atau 403): pemanggil memberi toast dan mengambil ulang. */
  onStale: (err: unknown) => void
}) {
  const now = order.booking_mode === "AVAILABLE_NOW"
  const fromOffers = mode === "accept" && now
  const withCrew = order.booking_mode === "SCHEDULED" && order.provider.provider_type === "BUSINESS" && mode !== "reassign"
  const pickAssignee = mode !== "crew"

  const workers = useMyWorkers(open && !fromOffers)
  const offers = useOrderOffers(order.id, open && fromOffers)
  const accept = useAcceptOrder(order.id)
  const reassign = useChangeAssignment(order.id)
  const crew = useSetCrew(order.id)
  const pending = accept.isPending || reassign.isPending || crew.isPending

  // Dipasang baru setiap kali dibuka (useOwnerActions), jadi nilai awal ini sekaligus pengosongan.
  // Atur pendamping mulai dari daftar yang sekarang.
  const [assignee, setAssignee] = useState<string | null>(null)
  const [crewIds, setCrewIds] = useState<string[]>(() => (mode === "crew" ? order.crew.map((c) => c.id) : []))
  const [failure, setFailure] = useState<string | null>(null)
  const failureRef = useRef<HTMLDivElement>(null)
  const headingId = useId()

  useEffect(() => {
    if (failure) failureRef.current?.focus()
  }, [failure])

  const source = fromOffers ? offers : workers
  const assignees: Candidate[] = fromOffers
    ? offerCandidates(offers.data ?? [])
    : assigneeCandidates(workers.data ?? [], order)
  const crewAssigneeId = mode === "crew" ? (order.assigned_worker?.id ?? null) : assignee
  const crewOptions = withCrew ? crewCandidates(workers.data ?? [], crewAssigneeId) : []
  const canSubmit = !pending && source.isSuccess && (pickAssignee ? assignee !== null : true)

  async function submit() {
    setFailure(null)
    try {
      if (mode === "accept") {
        // Pendamping yang ikut terpilih lalu dijadikan penanggung jawab tidak dikirim dua kali.
        const crewIdsToSend = withCrew ? crewIds.filter((id) => id !== assignee) : undefined
        await accept.mutateAsync({ assigned_worker_id: assignee!, ...(crewIdsToSend ? { crew_worker_ids: crewIdsToSend } : {}) })
      } else if (mode === "reassign") {
        await reassign.mutateAsync(assignee!)
      } else {
        await crew.mutateAsync(crewIds)
      }
      onOpenChange(false)
      onDone(COPY[mode].done)
    } catch (err) {
      const status = err instanceof ApiError ? err.status : null
      const code = err instanceof ApiError ? err.code : null
      // Matriks 6: kode ini berarti bug di klien (pendamping pada mode Sekarang), bukan salah pengguna.
      if (code === "CREW_NOT_ALLOWED_FOR_MODE") console.error("AssignDialog: pendamping dikirim untuk order Sekarang", order.id)
      const outcome = assignFailure(status, code)
      if (outcome === "stale") {
        onOpenChange(false)
        onStale(err)
        return
      }
      if (outcome === "pick_another") {
        setAssignee(null)
        void source.refetch()
      }
      setFailure(getErrorMessage(code))
    }
  }

  const copy = COPY[mode]
  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent aria-describedby={`${headingId}-desc`}>
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription id={`${headingId}-desc`}>
            {mode === "accept" && fromOffers && "Pilih dari pekerja yang ditawari pesanan ini. Pekerja yang sudah melewati tawaran tidak ditampilkan."}
            {mode === "accept" && !fromOffers && "Pilih penanggung jawab dari pekerja yang terpetakan ke jasa ini."}
            {mode === "reassign" && `Penanggung jawab sekarang: ${order.assigned_worker?.name ?? "belum ada"}. Pelanggan akan diberi tahu.`}
            {mode === "crew" && "Pendamping ikut diblokir jadwalnya selama pesanan ini. Pelanggan tidak melihat daftar pendamping."}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="flex flex-col gap-5">
          {failure && (
            <FormAlert tone="destructive" ref={failureRef}>
              {failure}
            </FormAlert>
          )}
          {source.isPending ? (
            <div className="flex flex-col gap-2" aria-busy="true" aria-label="Memuat pekerja">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : source.isError ? (
            <ErrorState message={getErrorMessage(source.error instanceof ApiError ? source.error.code : null)} onRetry={() => void source.refetch()} />
          ) : (
            <>
              {pickAssignee && (
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 text-sm font-semibold">Penanggung jawab</legend>
                  {assignees.length === 0 ? (
                    <EmptyCandidates fromOffers={fromOffers} />
                  ) : (
                    <ChoiceList>
                      {assignees.map((c) => (
                        <ChoiceRow
                          key={c.id}
                          type="radio"
                          name={`${headingId}-pj`}
                          value={c.id}
                          checked={assignee === c.id}
                          onChange={() => setAssignee(c.id)}
                          title={c.isOwner ? `${c.name} (kamu)` : c.name}
                          trailing={c.distanceMeters !== undefined ? formatJarak(c.distanceMeters) : undefined}
                        />
                      ))}
                    </ChoiceList>
                  )}
                </fieldset>
              )}
              {withCrew && (
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 text-sm font-semibold">{mode === "crew" ? "Pendamping" : "Pendamping (opsional)"}</legend>
                  {crewOptions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Tidak ada pekerja lain yang bisa jadi pendamping.</p>
                  ) : (
                    <ChoiceList>
                      {crewOptions.map((c) => (
                        <ChoiceRow
                          key={c.id}
                          type="checkbox"
                          name={`${headingId}-crew`}
                          value={c.id}
                          checked={crewIds.includes(c.id)}
                          onChange={(on) => setCrewIds((ids) => (on ? [...ids, c.id] : ids.filter((id) => id !== c.id)))}
                          title={c.isOwner ? `${c.name} (kamu)` : c.name}
                        />
                      ))}
                    </ChoiceList>
                  )}
                </fieldset>
              )}
            </>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
            Kembali
          </Button>
          <Button variant="primary" disabled={!canSubmit} loading={pending} onClick={() => void submit()}>
            {pending ? copy.pending : copy.submit}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function EmptyCandidates({ fromOffers }: { fromOffers: boolean }) {
  if (fromOffers) {
    return <p className="text-sm text-muted-foreground">Semua pekerja yang ditawari sudah melewati tawaran ini. Kamu masih bisa menolaknya.</p>
  }
  return (
    <p className="text-sm text-muted-foreground">
      Belum ada pekerja yang bisa ditugaskan ke jasa ini.{" "}
      <Link href="/usaha/jasa" className={LINK_CLASS}>
        Atur pekerja di Jasa saya
      </Link>
    </p>
  )
}
