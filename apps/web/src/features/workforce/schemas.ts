import { z } from "zod"
import type { FormErrorView } from "@/features/auth/schemas"
import { ApiError } from "@/lib/api-error"
import { getWorkforceErrorMessage } from "@/lib/error-messages"
import type { WorkerApplicationInput } from "@/types/api/provider"

// Batas sama dengan workers.schema.ts workerApplicationSchema.
export const EXPERIENCE_MAX = 2000
export const REJECT_REASON_MAX = 500

export const applyFormSchema = z.object({
  listing_ids: z.array(z.string()).min(1, "Pilih minimal satu jasa yang bisa kamu kerjakan"),
  display_name: z
    .string()
    .trim()
    .min(2, "Nama tampilan minimal 2 karakter")
    .max(100, "Nama tampilan paling banyak 100 karakter"),
  experience_note: z.string().trim().max(EXPERIENCE_MAX, `Pengalaman paling banyak ${EXPERIENCE_MAX} karakter`),
})

export type ApplyFormValues = z.infer<typeof applyFormSchema>

/** String kosong tidak dikirim: backend menolak experience_note kosong (min 1). */
export function toApplicationInput(values: ApplyFormValues): WorkerApplicationInput {
  const note = values.experience_note.trim()
  return {
    listing_ids: values.listing_ids,
    display_name: values.display_name.trim(),
    ...(note ? { experience_note: note } : {}),
  }
}

const APPLY_FIELDS = new Set<keyof ApplyFormValues>(["listing_ids", "display_name", "experience_note"])

/** 422 ke isian; jasa yang sudah tidak tayang (listing_ids) diarahkan ke daftar centang. */
export function mapApplyError(error: ApiError): FormErrorView<keyof ApplyFormValues> {
  if (error.code === "VALIDATION_ERROR") {
    const fields: Partial<Record<keyof ApplyFormValues, string>> = {}
    for (const detail of error.details) {
      const key = detail.path.split(".")[0] as keyof ApplyFormValues
      if (!APPLY_FIELDS.has(key) || fields[key]) continue
      fields[key] =
        key === "listing_ids" ? "Ada jasa yang sudah tidak tayang. Muat ulang halaman lalu pilih lagi." : detail.message
    }
    if (Object.keys(fields).length > 0) return { fields, form: null }
  }
  return { fields: {}, form: getWorkforceErrorMessage(error.code, "apply") }
}
