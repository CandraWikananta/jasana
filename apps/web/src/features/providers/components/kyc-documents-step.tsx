"use client"

import { CircleCheck, CircleX, FileText, Image as ImageIcon, LoaderCircle } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"
import { toast } from "sonner"
import { FileDropzone, fileKind, Thumbnail, type UploadItem } from "@/components/shared/file-dropzone"
import { Button } from "@/components/ui/button"
import { FieldError } from "@/features/auth/components/field-error"
import { FormAlert } from "@/features/auth/components/form-alert"
import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"
import { EVIDENCE_ACCEPT, evidenceHint } from "@/features/orders/evidence"
import { ACTION_ICON } from "@/lib/action-icons"
import { KYC_DOCUMENT_LABEL } from "@/lib/enum-labels"
import { formatUkuranBerkas } from "@/lib/format"
import { formatTanggalJam } from "@/lib/time"
import type { KycDocument, KycDocumentType } from "@/types/api/admin"
import type { ProviderDetail } from "@/types/api/provider"
import {
  BUSINESS_DOCUMENT_TYPES,
  documentSlots,
  requiredReady,
  uploadedFor,
  uploadOrder,
  type BusinessDocumentType,
  type DocumentSlot,
} from "../registration"
import type { useKycUpload } from "../use-kyc-upload"
import { BusinessSummary } from "./registration-status"

const SLOT_TITLE: Record<DocumentSlot["id"], string> = {
  KTP: KYC_DOCUMENT_LABEL.KTP,
  SELFIE_KTP: KYC_DOCUMENT_LABEL.SELFIE_KTP,
  business: `${KYC_DOCUMENT_LABEL.NPWP} atau ${KYC_DOCUMENT_LABEL.BUSINESS_LICENSE.toLowerCase()}`,
  CERTIFICATE: KYC_DOCUMENT_LABEL.CERTIFICATE,
}

const SLOT_HINT: Record<DocumentSlot["id"], string> = {
  KTP: "Foto atau pindaian KTP pemilik usaha, seluruh sisi depan terbaca.",
  SELFIE_KTP: "Foto wajahmu sambil memegang KTP yang sama. Wajah dan KTP sama-sama terlihat jelas.",
  business: "Cukup salah satu. Pilih jenisnya, lalu unggah berkasnya.",
  CERTIFICATE: "Pelengkap, misalnya sertifikat keahlian. Tidak wajib.",
}

/** Permukaan berkas (usulan D435): latar --muted bergaris, jelas berbeda dari kartu formulir. */
const SURFACE = "flex items-center gap-3 rounded-lg border border-border bg-muted p-3"
const TILE = "flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-card text-muted-foreground"

/**
 * Langkah Dokumen pendaftaran (PRD Frontend 5.8, R5): satu isian per dokumen sesuai tipe usaha (D46), satu berkas
 * per isian, multipart lewat API (D80). Berkas terpilih menunggu di antrean milik induk halaman (usulan D435) dan
 * baru dikirim saat Kirim ditekan, dengan urutan opsional dulu lalu wajib (uploadOrder). Begitu dokumen wajib
 * lengkap, backend memindahkan pendaftaran ke PENDING sendiri. Dokumen yang sudah masuk tidak bisa diganti
 * (tidak ada endpoint hapus), jadi Ganti hanya untuk berkas yang belum dikirim.
 */
export function KycDocumentsStep({
  provider,
  queue,
  businessType,
  onBusinessType,
  onEditBusiness,
}: {
  provider: ProviderDetail
  queue: ReturnType<typeof useKycUpload>
  businessType: BusinessDocumentType
  onBusinessType: (type: BusinessDocumentType) => void
  onEditBusiness: () => void
}) {
  const id = useId()
  const [missing, setMissing] = useState<Set<DocumentSlot["id"]>>(new Set())
  const [formError, setFormError] = useState<string | null>(null)
  const formErrorRef = useRef<HTMLDivElement>(null)
  const inputRefs = useRef(new Map<DocumentSlot["id"], HTMLInputElement | null>())

  const slots = documentSlots(provider.provider_type)
  const summary = requiredReady(slots, provider.documents, queue.ready)

  useEffect(() => {
    if (formError) formErrorRef.current?.focus()
  }, [formError])

  const typeFor = (slot: DocumentSlot): KycDocumentType => (slot.id === "business" ? businessType : slot.types[0]!)

  function stage(slot: DocumentSlot, file: File) {
    queue.stage(slot.id, file)
    setMissing((all) => {
      const next = new Set(all)
      next.delete(slot.id)
      return next
    })
  }

  async function submit() {
    setFormError(null)
    // Isian wajib yang belum punya dokumen di server maupun berkas yang siap dikirim.
    const empty = slots.filter((slot) => slot.requirement && !uploadedFor(slot, provider.documents) && !queue.ready(slot.id))
    setMissing(new Set(empty.map((slot) => slot.id)))
    if (empty.length > 0) {
      inputRefs.current.get(empty[0]!.id)?.focus()
      return
    }
    const jobs = uploadOrder(slots)
      .filter((slot) => queue.ready(slot.id))
      .map((slot) => ({ slot: slot.id, type: typeFor(slot) }))
    if (jobs.length === 0) return
    const outcome = await queue.upload(jobs)
    if (outcome.stateChanged) setFormError(outcome.stateChanged)
    // Hanya saat transisi: langkah ini hanya tampil selama DRAFT (usulan D436).
    if (outcome.last?.verification_status === "PENDING") toast.success("Formulir pendaftaran berhasil dikirim")
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <BusinessSummary provider={provider} />
        <Button icon={ACTION_ICON.ubah} variant="outline" className="self-start" disabled={queue.busy} onClick={onEditBusiness}>
          Ubah data usaha
        </Button>
      </div>

      {formError && (
        <FormAlert tone="destructive" id={`${id}-form`} ref={formErrorRef}>
          {formError}
        </FormAlert>
      )}

      <div className="flex flex-col gap-1">
        <h2 className="text-h3 font-semibold">Dokumen identitas</h2>
        <p className="text-sm text-muted-foreground">
          Admin memeriksa dokumen ini untuk verifikasi identitas usaha. Berkasnya disimpan privat dan tidak pernah tampil ke
          pelanggan.
        </p>
      </div>

      {slots.map((slot) => {
        const uploaded = uploadedFor(slot, provider.documents)
        const item = queue.items[slot.id]
        const errorId = `${id}-${slot.id}-error`
        return (
          <fieldset key={slot.id} className="flex min-w-0 flex-col gap-3" aria-describedby={missing.has(slot.id) ? errorId : undefined}>
            <legend className="mb-1 flex flex-wrap items-baseline gap-x-2 text-base font-semibold">
              {SLOT_TITLE[slot.id]}
              <span className="text-sm font-normal text-muted-foreground">{slot.requirement ? "Wajib" : "Opsional"}</span>
            </legend>
            {uploaded ? (
              <UploadedDocument document={uploaded} />
            ) : (
              <>
                <p className="text-sm text-muted-foreground">{SLOT_HINT[slot.id]}</p>
                {slot.id === "business" && (
                  <ChoiceList className="sm:max-w-md">
                    {BUSINESS_DOCUMENT_TYPES.map((type) => (
                      <ChoiceRow
                        key={type}
                        type="radio"
                        name={`${id}-business-type`}
                        value={type}
                        checked={businessType === type}
                        onChange={(checked) => checked && onBusinessType(type)}
                        title={KYC_DOCUMENT_LABEL[type]}
                      />
                    ))}
                  </ChoiceList>
                )}
                {item ? (
                  <StagedFile
                    item={item}
                    title={SLOT_TITLE[slot.id]}
                    disabled={queue.busy}
                    inputRef={(el) => {
                      inputRefs.current.set(slot.id, el)
                    }}
                    onReplace={(file) => stage(slot, file)}
                    onRemove={() => queue.remove(slot.id)}
                  />
                ) : (
                  <FileDropzone
                    items={[]}
                    multiple={false}
                    label={`Berkas ${SLOT_TITLE[slot.id]}`}
                    accept={EVIDENCE_ACCEPT}
                    hint={evidenceHint(queue.maxMb)}
                    disabled={queue.busy}
                    inputRef={(el) => {
                      inputRefs.current.set(slot.id, el)
                    }}
                    onAdd={(files) => stage(slot, files[0]!)}
                    onRemove={() => queue.remove(slot.id)}
                  />
                )}
                {missing.has(slot.id) && <FieldError id={errorId} message={`Pilih berkas ${SLOT_TITLE[slot.id]}.`} />}
              </>
            )}
          </fieldset>
        )
      })}

      <p aria-live="polite" className="rounded-lg bg-muted px-4 py-3 text-sm">
        <span className="font-semibold tabular-nums">
          Dokumen wajib: {summary.ready} dari {summary.total} siap.
        </span>{" "}
        Setelah semuanya siap, tekan Kirim untuk diperiksa admin.
      </p>

      <Button icon={ACTION_ICON.unggah} size="lg" className="self-start" loading={queue.busy} onClick={() => void submit()}>
        {queue.busy ? "Mengunggah…" : "Kirim untuk diperiksa"}
      </Button>
    </div>
  )
}

/** Dokumen yang sudah di server. Pemilik tidak mendapat signed URL berkasnya (D80), jadi tanpa pratinjau. */
function UploadedDocument({ document }: { document: KycDocument }) {
  return (
    <div className={SURFACE}>
      <span aria-hidden className={TILE}>
        <FileText className="size-6" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-semibold break-words">{KYC_DOCUMENT_LABEL[document.document_type]}</span>
        <span className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
          <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
          <span className="font-medium text-success">Terunggah</span>
          <span aria-hidden>·</span>
          {formatTanggalJam(document.uploaded_at)}
        </span>
      </span>
    </div>
  )
}

/** Berkas terpilih yang belum dikirim: pratinjau lokal, status, Ganti, dan Hapus. */
function StagedFile({
  item,
  title,
  disabled,
  inputRef,
  onReplace,
  onRemove,
}: {
  item: UploadItem
  title: string
  disabled: boolean
  inputRef: (el: HTMLInputElement | null) => void
  onReplace: (file: File) => void
  onRemove: () => void
}) {
  const local = useRef<HTMLInputElement | null>(null)
  const { isPdf, isImage } = fileKind(item.file)
  const Icon = isPdf ? FileText : ImageIcon
  const busy = item.status === "uploading"
  return (
    <div className="flex flex-col gap-2">
      <div className={SURFACE}>
        <span className={TILE}>
          {isImage ? <Thumbnail file={item.file} className="size-full rounded-none border-0" /> : <Icon aria-hidden className="size-6" />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-sm font-semibold" title={item.file.name}>
            {item.file.name}
          </span>
          <span role="status" className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
            <span className="tabular-nums">{formatUkuranBerkas(item.file.size)}</span>
            <span aria-hidden>·</span>
            {busy ? (
              <>
                <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
                Mengunggah…
              </>
            ) : item.status === "error" ? (
              <span className="font-medium text-destructive">Belum terkirim</span>
            ) : (
              "Belum dikirim"
            )}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-stretch sm:flex-row sm:items-center">
          <Button type="button" variant="ghost" size="md" className="px-3" disabled={disabled} onClick={() => local.current?.click()}>
            Ganti<span className="sr-only">{` berkas ${title}`}</span>
          </Button>
          <Button type="button" variant="ghost" size="md" className="px-3" disabled={disabled} onClick={onRemove}>
            Hapus<span className="sr-only">{` berkas ${title}`}</span>
          </Button>
        </span>
        <input
          ref={(el) => {
            local.current = el
            inputRef(el)
          }}
          type="file"
          accept={EVIDENCE_ACCEPT}
          aria-label={`Ganti berkas ${title}`}
          tabIndex={-1}
          className="sr-only"
          disabled={disabled}
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ""
            if (file) onReplace(file)
          }}
        />
      </div>
      {item.status === "error" && (
        <p role="alert" className="flex items-start gap-1.5 text-sm font-medium text-destructive">
          <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
          {item.error ?? "Gagal diunggah"}
        </p>
      )}
    </div>
  )
}
