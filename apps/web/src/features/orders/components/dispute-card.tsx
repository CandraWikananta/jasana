"use client"

import { useQueryClient } from "@tanstack/react-query"
import { ExternalLink, FileText } from "lucide-react"
import { useCallback, useId, useRef, useState } from "react"
import { toast } from "sonner"
import { FileDropzone, type UploadItem } from "@/components/shared/file-dropzone"
import { MoneyText } from "@/components/shared/money-text"
import { EnumBadge } from "@/components/shared/status-badge"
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
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { ErrorState } from "@/components/shared/error-state"
import { FormAlert } from "@/features/auth/components/form-alert"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-client"
import { DISPUTE_CATEGORY_LABEL, DISPUTE_STATUS_META, disputeCategoriesFor } from "@/lib/enum-labels"
import { getErrorMessage } from "@/lib/error-messages"
import { formatAngka } from "@/lib/format"
import { qk } from "@/lib/query-keys"
import { formatTanggalJam } from "@/lib/time"
import type { DisputeCategory, DisputeDetail } from "@/types/api/dispute"
import { EVIDENCE_ACCEPT, EVIDENCE_MAX_PER_PARTY, evidenceHint, isAcceptedEvidence, tooLargeMessage } from "../evidence"
import { usePublicSettings } from "@/features/settings/queries"
import { useOpenDispute, useUploadEvidence } from "../queries"
import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"

/** Cermin batas `description` openDisputeSchema backend (2000), bukan setting. */
const DESCRIPTION_MAX = 2000
const DESCRIPTION_COUNTER_FROM = 1600
/** Batas ukuran bukti dari GET /settings (H181), untuk teks area unggah dan pesan 413. */
function useEvidenceMaxMb() {
  return usePublicSettings().data?.dispute_evidence_max_size_mb
}

export const DISPUTE_CARD_ID = "kartu-komplain"

// ---------------------------------------------------------------------------
// Antrean unggah bukti (usulan D297): satu berkas per request, berurutan, status per berkas.
// ---------------------------------------------------------------------------

let seq = 0

export function useEvidenceQueue(onConflict: (err: unknown) => void) {
  const client = useQueryClient()
  const upload = useUploadEvidence()
  const maxMb = useEvidenceMaxMb()
  const [items, setItems] = useState<UploadItem[]>([])
  const patch = (key: string, next: Partial<UploadItem>) =>
    setItems((list) => list.map((item) => (item.key === key ? { ...item, ...next } : item)))

  /** Jenis yang pasti ditolak langsung ditandai gagal tanpa Coba lagi; sisanya menunggu unggah. */
  const stage = useCallback((files: File[], room: number): UploadItem[] => {
    const staged = files.map((file): UploadItem =>
      isAcceptedEvidence(file)
        ? { key: `bukti-${++seq}`, file, status: "idle" }
        : { key: `bukti-${++seq}`, file, status: "error", error: getErrorMessage("UNSUPPORTED_FILE_TYPE"), retryable: false },
    )
    const accepted = staged.filter((i) => i.status === "idle")
    if (accepted.length > room) toast(room === 0 ? "Jatah bukti sudah habis." : `Hanya ${room} berkas lagi yang bisa ditambahkan.`)
    const keep = new Set(accepted.slice(0, room).map((i) => i.key))
    const next = staged.filter((i) => i.status === "error" || keep.has(i.key))
    setItems((list) => [...list, ...next])
    return next
  }, [])

  async function send(disputeId: string, list: UploadItem[]) {
    let changed = false
    for (const item of list) {
      if (item.status !== "idle" && !(item.status === "error" && item.retryable !== false)) continue
      patch(item.key, { status: "uploading", error: undefined })
      try {
        await upload.mutateAsync({ disputeId, file: item.file })
        patch(item.key, { status: "done" })
        changed = true
      } catch (err) {
        const code = err instanceof ApiError ? err.code : null
        // Komplain sudah diputus atau jatah habis: kondisi berubah, halaman diperbarui (Matriks 6).
        const final = code === "DISPUTE_STATE_CONFLICT" || code === "DISPUTE_EVIDENCE_LIMIT_REACHED" || code === "UNSUPPORTED_FILE_TYPE" || code === "PAYLOAD_TOO_LARGE"
        patch(item.key, { status: "error", error: code === "PAYLOAD_TOO_LARGE" ? tooLargeMessage(maxMb) : getErrorMessage(code), retryable: !final })
        if (code === "DISPUTE_STATE_CONFLICT") onConflict(err)
      }
    }
    if (!changed) return
    await client.invalidateQueries({ queryKey: qk.disputes.detail(disputeId) })
    // Berkas terunggah kini tampil di daftar bukti dari server, jadi barisnya dibuang dari antrean.
    setItems((list) => list.filter((i) => i.status !== "done"))
  }

  return {
    items,
    maxMb,
    uploading: upload.isPending,
    stage,
    send,
    retry: (disputeId: string, key: string) => {
      const item = items.find((i) => i.key === key)
      if (item) void send(disputeId, [item])
    },
    remove: (key: string) => setItems((list) => list.filter((i) => i.key !== key)),
    reset: () => setItems([]),
  }
}

type Queue = ReturnType<typeof useEvidenceQueue>

// ---------------------------------------------------------------------------
// Formulir ajukan komplain (usulan D295)
// ---------------------------------------------------------------------------

/**
 * Muncul di tempat setelah "Ajukan komplain" ditekan, Batal menutupnya. Kirim melewati AlertDialog
 * (DS 9, konfirmasi wajib). Urutan: POST komplain (JSON), lalu bukti diunggah satu per satu. Bukti
 * yang gagal tetap di antrean ringkasan komplain dan bisa dicoba lagi; komplainnya tetap terbuka.
 */
export function DisputeForm({
  orderId,
  side,
  queue,
  onCancel,
  onError,
}: {
  orderId: string
  side: "CLIENT" | "PROVIDER"
  queue: Queue
  onCancel: () => void
  onError: (err: unknown) => string | void
}) {
  const open = useOpenDispute(orderId)
  const [category, setCategory] = useState<DisputeCategory | null>(null)
  const [description, setDescription] = useState("")
  const [errors, setErrors] = useState<{ category?: string; description?: string }>({})
  const [confirming, setConfirming] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const descId = useId()
  const counterId = useId()
  const categoryErrorId = useId()
  const descErrorId = useId()
  const textRef = useRef<HTMLTextAreaElement>(null)
  const busy = open.isPending

  function validate(): boolean {
    const next: typeof errors = {}
    if (!category) next.category = "Pilih alasan komplain"
    if (!description.trim()) next.description = "Jelaskan masalahnya"
    setErrors(next)
    if (next.category) document.getElementsByName("kategori-komplain")[0]?.focus()
    else if (next.description) textRef.current?.focus()
    return !next.category && !next.description
  }

  async function submit() {
    setFailure(null)
    try {
      const dispute = await open.mutateAsync({ category: category!, description: description.trim() })
      setConfirming(false)
      toast.success("Komplain diajukan")
      const staged = queue.items
      onCancel()
      if (staged.some((i) => i.status === "idle")) void queue.send(dispute.id, staged)
    } catch (err) {
      const message = onError(err)
      if (message) setFailure(message)
      else setConfirming(false)
    }
  }

  return (
    <section id={DISPUTE_CARD_ID} aria-labelledby="judul-ajukan-komplain" className="flex scroll-mt-24 flex-col gap-4 rounded-lg border border-border bg-card p-4 md:p-5">
      <div className="flex flex-col gap-1">
        <h2 id="judul-ajukan-komplain" className="text-h3 font-semibold">
          Ajukan komplain
        </h2>
        <p className="text-sm text-muted-foreground">Admin memeriksa komplainmu bersama bukti dan pesan dalam pesanan ini.</p>
      </div>
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (validate()) setConfirming(true)
        }}
      >
        <fieldset className="flex flex-col gap-2" aria-describedby={errors.category ? categoryErrorId : undefined}>
          <legend className="mb-2 text-sm font-medium">Alasan</legend>
          <ChoiceList>
            {disputeCategoriesFor(side).map((c) => (
              <ChoiceRow
                key={c}
                type="radio"
                name="kategori-komplain"
                value={c}
                checked={category === c}
                onChange={() => {
                  setCategory(c)
                  setErrors((e) => ({ ...e, category: undefined }))
                }}
                title={DISPUTE_CATEGORY_LABEL[c]}
              />
            ))}
          </ChoiceList>
          {errors.category && (
            <p id={categoryErrorId} className="text-sm font-medium text-destructive">
              {errors.category}
            </p>
          )}
        </fieldset>

        <div className="flex flex-col gap-2">
          <Label htmlFor={descId}>Penjelasan</Label>
          <Textarea
            ref={textRef}
            id={descId}
            rows={5}
            autoComplete="off"
            maxLength={DESCRIPTION_MAX}
            value={description}
            disabled={busy}
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={[description.length >= DESCRIPTION_COUNTER_FROM ? counterId : null, errors.description ? descErrorId : null].filter(Boolean).join(" ") || undefined}
            onChange={(e) => {
              setDescription(e.target.value)
              if (e.target.value.trim()) setErrors((x) => ({ ...x, description: undefined }))
            }}
          />
          {description.length >= DESCRIPTION_COUNTER_FROM && (
            <p id={counterId} className="text-xs text-muted-foreground tabular-nums">
              {formatAngka(description.length)}/{formatAngka(DESCRIPTION_MAX)}
            </p>
          )}
          {errors.description && (
            <p id={descErrorId} className="text-sm font-medium text-destructive">
              {errors.description}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">
            Bukti <span className="font-normal text-muted-foreground">(opsional, paling banyak {EVIDENCE_MAX_PER_PARTY})</span>
          </p>
          <FileDropzone
            items={queue.items}
            accept={EVIDENCE_ACCEPT}
            hint={evidenceHint(queue.maxMb)}
            disabled={busy}
            onAdd={(files) => queue.stage(files, EVIDENCE_MAX_PER_PARTY - queue.items.filter((i) => i.status === "idle").length)}
            onRemove={queue.remove}
          />
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => {
              queue.reset()
              onCancel()
            }}
          >
            Batal
          </Button>
          <Button icon={ACTION_ICON.komplain} type="submit" disabled={busy}>
            Ajukan komplain
          </Button>
        </div>
      </form>

      <AlertDialog open={confirming} onOpenChange={(next) => !busy && !next && (setConfirming(false), setFailure(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ajukan komplain?</AlertDialogTitle>
            <AlertDialogDescription>
              Dana pesanan ditahan sampai admin memutuskan, dan komplain tidak bisa ditarik kembali.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {failure && <FormAlert tone="destructive">{failure}</FormAlert>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Kembali</AlertDialogCancel>
            <Button icon={ACTION_ICON.komplain} variant="destructive" loading={busy} onClick={() => void submit()}>
              {busy ? "Mengajukan…" : "Ajukan komplain"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Ringkasan komplain, bukti, putusan, dan Tambah bukti (Matriks 2.9)
// ---------------------------------------------------------------------------

export function DisputeSummary({
  dispute,
  loading,
  failed,
  onRetry,
  meId,
  clientId,
  queue,
  adding,
  onDoneAdding,
  evidenceLeft,
  addRef,
}: {
  dispute: DisputeDetail | undefined
  loading: boolean
  failed: boolean
  onRetry: () => void
  meId: string
  clientId: string
  /** Bagian Tambah bukti; tanpa ini (admin, Matriks 2.9 A) kartu hanya dibaca. */
  queue?: Queue
  adding?: boolean
  onDoneAdding?: () => void
  evidenceLeft?: number
  addRef?: React.Ref<HTMLInputElement>
}) {
  const who = (userId: string) => (userId === meId ? "Kamu" : userId === clientId ? "Pelanggan" : "Penyedia")
  const pending = (queue?.items.length ?? 0) > 0

  return (
    <section id={DISPUTE_CARD_ID} aria-labelledby="judul-komplain" className="flex scroll-mt-24 flex-col gap-4 rounded-lg border border-border bg-card p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="judul-komplain" className="text-h3 font-semibold">
          Komplain
        </h2>
        {dispute && <EnumBadge meta={DISPUTE_STATUS_META[dispute.status]} />}
      </div>

      {!dispute && loading && (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Memuat komplain">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      )}
      {!dispute && !loading && failed && <ErrorState message="Komplain gagal dimuat." onRetry={onRetry} />}

      {dispute && (
        <>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="flex flex-col gap-0.5">
              <dt className="text-muted-foreground">Alasan</dt>
              <dd className="font-medium">{DISPUTE_CATEGORY_LABEL[dispute.category]}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-muted-foreground">Diajukan</dt>
              <dd className="font-medium">{`${who(dispute.raised_by_user_id)}, ${formatTanggalJam(dispute.created_at)}`}</dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:col-span-2">
              <dt className="text-muted-foreground">Penjelasan</dt>
              <dd className="break-words whitespace-pre-line">{dispute.description}</dd>
            </div>
          </dl>

          {dispute.resolution_note && (
            <div className="flex flex-col gap-1 rounded-md bg-muted p-3 text-sm">
              <p className="font-semibold">
                Putusan admin
                {dispute.resolved_at && <span className="font-normal text-muted-foreground">{` · ${formatTanggalJam(dispute.resolved_at)}`}</span>}
              </p>
              <p className="break-words whitespace-pre-line">{dispute.resolution_note}</p>
              {dispute.refund_amount !== null && (
                <p>
                  Dana dikembalikan ke pelanggan <MoneyText amount={dispute.refund_amount} className="font-semibold" />
                </p>
              )}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Bukti</h3>
            {dispute.evidences.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada bukti.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
                {dispute.evidences.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-3 py-2">
                    <EvidenceThumb type={e.file_type} url={e.signed_url} label={`Bukti dari ${who(e.uploaded_by_user_id)}`} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm font-medium">{who(e.uploaded_by_user_id)}</span>
                      {e.description && <span className="text-sm break-words">{e.description}</span>}
                      <span className="text-xs text-muted-foreground">{formatTanggalJam(e.created_at)}</span>
                    </span>
                    {e.signed_url && (
                      <Button asChild variant="ghost" size="md">
                        <a href={e.signed_url} target="_blank" rel="noopener noreferrer">
                          Buka
                          <ExternalLink aria-hidden />
                          <span className="sr-only">{` bukti dari ${who(e.uploaded_by_user_id)} di tab baru`}</span>
                        </a>
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {queue && (adding || pending) && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">{adding ? "Tambah bukti" : "Unggahan bukti"}</h3>
              <FileDropzone
                items={queue.items}
                accept={EVIDENCE_ACCEPT}
                hint={evidenceHint(queue.maxMb)}
                inputRef={addRef}
                disabled={!adding || queue.uploading}
                onAdd={(files) => {
                  // Di mode Tambah bukti berkas langsung diunggah, tanpa tombol kirim kedua.
                  const room = Math.max(0, (evidenceLeft ?? 0) - queue.items.filter((i) => i.status === "idle" || i.status === "uploading").length)
                  const staged = queue.stage(files, room)
                  void queue.send(dispute.id, staged)
                }}
                onRemove={queue.remove}
                onRetry={(key) => queue.retry(dispute.id, key)}
                footer={evidenceLeft !== undefined ? `Kamu sudah mengunggah ${EVIDENCE_MAX_PER_PARTY - evidenceLeft} dari ${EVIDENCE_MAX_PER_PARTY} bukti.` : undefined}
              />
              {adding && (
                <Button
                  type="button"
                  variant="outline"
                  className="self-end"
                  disabled={queue.uploading}
                  onClick={onDoneAdding}
                >
                  Selesai
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}

/**
 * Signed URL privat berumur pendek: `<img>` biasa, bukan next/image, supaya optimizer server tidak
 * menyimpan salinannya (aturan web, jebakan 13). PDF cukup ikon.
 */
function EvidenceThumb({ type, url, label }: { type: string; url: string | null; label: string }) {
  if (type === "application/pdf" || !url) {
    return (
      <span className="flex size-14 shrink-0 items-center justify-center rounded-md bg-muted">
        <FileText aria-hidden className="size-6 text-muted-foreground" />
      </span>
    )
  }
  // eslint-disable-next-line @next/next/no-img-element -- berkas privat bersigned URL, lihat komentar di atas
  return <img src={url} alt={label} width={56} height={56} decoding="async" referrerPolicy="no-referrer" className="size-14 shrink-0 rounded-md border border-border bg-muted object-cover" />
}
