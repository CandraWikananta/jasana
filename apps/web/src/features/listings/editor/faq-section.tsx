"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { useFieldArray, useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { applyFormError } from "@/features/account/form-error"
import { describedBy, FieldError } from "@/features/auth/components/field-error"
import { FormAlert } from "@/features/auth/components/form-alert"
import type { FormErrorView } from "@/features/auth/schemas"
import { keepFieldFocus } from "@/features/auth/keep-field-focus"
import { usePublicSettings } from "@/features/settings/queries"
import { ACTION_ICON } from "@/lib/action-icons"
import type { ApiError } from "@/lib/api-error"
import { formatAngka } from "@/lib/format"
import type { OwnerListing } from "@/types/api/listing"
import { putListingFaqs } from "../api"
import { useRegisterSave, useReportDirty } from "./unsaved-guard"

// Batas teks mengikuti listings.schema.ts faqsSchema.
const QUESTION_MAX = 200
const ANSWER_MAX = 2000

const faqSchema = z.object({
  faqs: z.array(
    z.object({
      question: z.string().trim().min(1, "Isi pertanyaannya.").max(QUESTION_MAX, `Pertanyaan maksimal ${QUESTION_MAX} karakter.`),
      answer: z.string().trim().min(1, "Isi jawabannya.").max(ANSWER_MAX, `Jawaban maksimal ${formatAngka(ANSWER_MAX)} karakter.`),
    }),
  ),
})
type FaqValues = z.infer<typeof faqSchema>
type FaqField = "faqs" | `faqs.${number}.question` | `faqs.${number}.answer`

/** 422 dari server: `faqs` berarti melewati batas, `faqs.<i>.<field>` menunjuk isiannya. */
function mapFaqError(limit: number | undefined) {
  return (error: ApiError): FormErrorView<FaqField> => {
    if (error.code !== "VALIDATION_ERROR") return { fields: {}, form: error.message }
    const fields: Partial<Record<FaqField, string>> = {}
    for (const { path } of error.details) {
      if (path === "faqs") return { fields: {}, form: limit ? `FAQ paling banyak ${formatAngka(limit)} butir.` : "Jumlah FAQ melewati batas." }
      const match = /^faqs\.(\d+)\.(question|answer)$/.exec(path)
      if (match) fields[`faqs.${Number(match[1])}.${match[2] as "question" | "answer"}`] ??= "Periksa lagi isian ini."
    }
    return Object.keys(fields).length > 0 ? { fields, form: null } : { fields: {}, form: error.message }
  }
}

/**
 * FAQ jasa (PRD Frontend 5.9 bagian 6, D78). PUT menulis ulang seluruh daftar dalam urutan yang tampil.
 * Batas jumlah dari GET /settings `listing_faq_max_items` (usulan D357); server tetap penentu.
 */
export function FaqSection({ listing, onSaved }: { listing: OwnerListing; onSaved: (listing: OwnerListing) => Promise<void> }) {
  const id = useId()
  const limit = usePublicSettings().data?.listing_faq_max_items
  const [formError, setFormError] = useState<string | null>(null)
  const formErrorRef = useRef<HTMLDivElement>(null)
  const defaultValues = useMemo(() => ({ faqs: listing.faqs.map((f) => ({ question: f.question, answer: f.answer })) }), [listing.faqs])
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FaqValues>({ resolver: zodResolver(faqSchema), mode: "onTouched", defaultValues })
  const { fields, append, remove, swap } = useFieldArray({ control, name: "faqs" })
  useReportDirty("faq", isDirty)
  const full = limit !== undefined && fields.length >= limit

  useEffect(() => {
    if (formError) formErrorRef.current?.focus()
  }, [formError])

  /** true kalau tersimpan atau tidak ada yang perlu disimpan; dipakai tombol Simpan dan "Simpan dan lanjut" (R5). */
  async function save(values: FaqValues): Promise<boolean> {
    setFormError(null)
    if (!isDirty) {
      toast("Belum ada perubahan untuk disimpan.")
      return true
    }
    try {
      await onSaved(await putListingFaqs(listing.id, values.faqs.map((f) => ({ question: f.question.trim(), answer: f.answer.trim() }))))
      toast.success("FAQ disimpan.")
      return true
    } catch (error) {
      setFormError(applyFormError(error, mapFaqError(limit), setError))
      return false
    }
  }
  const submit = handleSubmit(async (values) => {
    await save(values)
  })
  useRegisterSave("faq", async () => {
    let ok = false
    await handleSubmit(async (values) => {
      ok = await save(values)
    })()
    return ok
  })

  return (
    <form onSubmit={submit} onMouseDown={keepFieldFocus} noValidate aria-label="FAQ" className="flex flex-col gap-4">
      {formError && (
        <FormAlert tone="destructive" id={`${id}-form`} ref={formErrorRef}>
          {formError}
        </FormAlert>
      )}
      {fields.length === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada FAQ. Jawab di muka yang sering ditanyakan pelanggan, misalnya soal alat atau garansi.</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {fields.map((field, index) => {
            const n = index + 1
            const qError = errors.faqs?.[index]?.question?.message
            const aError = errors.faqs?.[index]?.answer?.message
            return (
              <li key={field.id} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold">Pertanyaan {n}</span>
                  <div className="flex items-center gap-1">
                    <Button type="button" variant="ghost" size="icon" aria-label={`Naikkan pertanyaan ${n}`} disabled={index === 0} onClick={() => swap(index, index - 1)}>
                      <ArrowUp aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Turunkan pertanyaan ${n}`}
                      disabled={index === fields.length - 1}
                      onClick={() => swap(index, index + 1)}
                    >
                      <ArrowDown aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Hapus pertanyaan ${n}`}
                      className="text-destructive hover:text-destructive"
                      onClick={() => remove(index)}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${field.id}-q`} className="text-sm font-medium">
                    Pertanyaan
                  </label>
                  <Input
                    id={`${field.id}-q`}
                    autoComplete="off"
                    aria-invalid={qError ? true : undefined}
                    aria-describedby={describedBy(qError && `${field.id}-q-error`)}
                    {...register(`faqs.${index}.question`)}
                  />
                  <FieldError id={`${field.id}-q-error`} message={qError} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${field.id}-a`} className="text-sm font-medium">
                    Jawaban
                  </label>
                  <Textarea
                    id={`${field.id}-a`}
                    rows={3}
                    aria-invalid={aError ? true : undefined}
                    aria-describedby={describedBy(aError && `${field.id}-a-error`)}
                    {...register(`faqs.${index}.answer`)}
                  />
                  <FieldError id={`${field.id}-a-error`} message={aError} />
                </div>
              </li>
            )
          })}
        </ol>
      )}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Button icon={ACTION_ICON.tambah} type="button" variant="outline" disabled={full} onClick={() => append({ question: "", answer: "" }, { shouldFocus: true })}>
          Tambah pertanyaan
        </Button>
        {limit !== undefined && (
          <span className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
            {formatAngka(fields.length)} dari {formatAngka(limit)} pertanyaan{full ? ", sudah penuh" : ""}
          </span>
        )}
      </div>
      <div className="flex flex-col sm:flex-row">
        <Button icon={ACTION_ICON.simpan} type="submit" size="lg" loading={isSubmitting}>
          {isSubmitting ? "Menyimpan…" : "Simpan FAQ"}
        </Button>
      </div>
    </form>
  )
}
