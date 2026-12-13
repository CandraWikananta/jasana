"use client"

import { CircleCheck } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"
import { FileDropzone } from "@/components/shared/file-dropzone"
import { Button } from "@/components/ui/button"
import { FieldError } from "@/features/auth/components/field-error"
import { FormAlert } from "@/features/auth/components/form-alert"
import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"
import { EVIDENCE_ACCEPT, evidenceHint } from "@/features/orders/evidence"
import { ACTION_ICON } from "@/lib/action-icons"
import { KYC_DOCUMENT_LABEL } from "@/lib/enum-labels"
import { formatTanggalJam } from "@/lib/time"
import type { KycDocumentType } from "@/types/api/admin"
import type { ProviderDetail } from "@/types/api/provider"
import { BUSINESS_DOCUMENT_TYPES, documentSlots, uploadedFor, type BusinessDocumentType, type DocumentSlot } from "../registration"
import { useKycUpload } from "../use-kyc-upload"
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

/**
 * Langkah 2 pendaftaran (PRD Frontend 5.8): satu isian per dokumen sesuai tipe usaha (D46), satu berkas
 * per isian, multipart lewat API (D80). Tidak ada tombol kirim di backend: begitu dokumen wajib lengkap,
 * pendaftaran pindah ke PENDING sendiri, jadi tombol di sini mengunggah berkas yang dipilih secara berurutan.
 * Dokumen yang sudah masuk tidak bisa diganti (tidak ada endpoint hapus, calon hutang H).
 */
export function KycDocumentsStep({ provider, onEditBusiness }: { provider: ProviderDetail; onEditBusiness: () => void }) {
  const id = useId()
  const queue = useKycUpload()
  const [businessType, setBusinessType] = useState<BusinessDocumentType>("NPWP")
  const [missing, setMissing] = useState<Set<DocumentSlot["id"]>>(new Set())
  const [formError, setFormError] = useState<string | null>(null)
  const formErrorRef = useRef<HTMLDivElement>(null)
  const inputRefs = useRef(new Map<DocumentSlot["id"], HTMLInputElement | null>())

  const slots = documentSlots(provider.provider_type)

  useEffect(() => {
    if (formError) formErrorRef.current?.focus()
  }, [formError])

  const typeFor = (slot: DocumentSlot): KycDocumentType => (slot.id === "business" ? businessType : slot.types[0]!)

  async function submit() {
    setFormError(null)
    // Isian wajib yang belum punya dokumen di server maupun berkas yang siap dikirim.
    const empty = slots.filter(
      (slot) => slot.requirement && !uploadedFor(slot, provider.documents) && !queue.ready(slot.id),
    )
    setMissing(new Set(empty.map((slot) => slot.id)))
    if (empty.length > 0) {
      inputRefs.current.get(empty[0]!.id)?.focus()
      return
    }
    const jobs = slots.filter((slot) => queue.ready(slot.id)).map((slot) => ({ slot: slot.id, type: typeFor(slot) }))
    if (jobs.length === 0) return
    const outcome = await queue.upload(jobs)
    if (outcome.stateChanged) setFormError(outcome.stateChanged)
  }

  return (
    <div className="flex max-w-2xl flex-col gap-8">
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

      <p className="text-sm text-muted-foreground">
        Admin memeriksa dokumen ini untuk verifikasi identitas usaha. Berkasnya disimpan privat dan tidak pernah tampil ke
        pelanggan.
      </p>

      {slots.map((slot) => {
        const uploaded = uploadedFor(slot, provider.documents)
        const item = queue.items[slot.id]
        const errorId = `${id}-${slot.id}-error`
        return (
          <fieldset key={slot.id} className="flex flex-col gap-3" aria-describedby={missing.has(slot.id) ? errorId : undefined}>
            <legend className="mb-1 flex flex-wrap items-baseline gap-x-2 text-base font-semibold">
              {SLOT_TITLE[slot.id]}
              <span className="text-sm font-normal text-muted-foreground">{slot.requirement ? "Wajib" : "Opsional"}</span>
            </legend>
            {uploaded ? (
              <p className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-sm">
                <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
                <span>
                  <span className="font-semibold">{KYC_DOCUMENT_LABEL[uploaded.document_type]}</span> terunggah{" "}
                  {formatTanggalJam(uploaded.uploaded_at)}
                </span>
              </p>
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
                        onChange={(checked) => checked && setBusinessType(type)}
                        title={KYC_DOCUMENT_LABEL[type]}
                      />
                    ))}
                  </ChoiceList>
                )}
                <FileDropzone
                  items={item ? [item] : []}
                  multiple={false}
                  preview
                  label={`Berkas ${SLOT_TITLE[slot.id]}`}
                  accept={EVIDENCE_ACCEPT}
                  hint={evidenceHint(queue.maxMb)}
                  disabled={queue.busy}
                  inputRef={(el) => {
                    inputRefs.current.set(slot.id, el)
                  }}
                  onAdd={(files) => {
                    queue.stage(slot.id, files[0]!)
                    setMissing((all) => {
                      const next = new Set(all)
                      next.delete(slot.id)
                      return next
                    })
                  }}
                  onRemove={() => queue.remove(slot.id)}
                  onRetry={() => void queue.upload([{ slot: slot.id, type: typeFor(slot) }])}
                />
                {missing.has(slot.id) && <FieldError id={errorId} message={`Pilih berkas ${SLOT_TITLE[slot.id]}.`} />}
              </>
            )}
          </fieldset>
        )
      })}

      <Button icon={ACTION_ICON.unggah} size="lg" className="self-start" loading={queue.busy} onClick={() => void submit()}>
        {queue.busy ? "Mengunggah…" : "Kirim untuk diperiksa"}
      </Button>
    </div>
  )
}
