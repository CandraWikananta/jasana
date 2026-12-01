"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useCallback, useEffect, useId, useRef } from "react"
import { useForm, useWatch, type FieldValues, type Path, type UseFormSetError } from "react-hook-form"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { describedBy, FieldError, FieldHint } from "@/features/auth/components/field-error"
import { FormAlert } from "@/features/auth/components/form-alert"
import { ApiError } from "@/lib/api-client"
import { getAdminErrorMessage } from "@/lib/error-messages"
import { formatAngka } from "@/lib/format"
import type { Category } from "@/types/api/catalog"
import { SLUG_PATTERN, slugify } from "../catalog-rules"

// ---------------------------------------------------------------------------
// Kerangka bersama
// ---------------------------------------------------------------------------

/** Kolom isian dengan label, teks bantu, dan galat yang terhubung lewat aria-describedby (DS 6.1). */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string
  hint?: React.ReactNode
  error?: string
  children: (props: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy(hint ? `${id}-hint` : null, error ? `${id}-error` : null),
      })}
      {hint && <FieldHint id={`${id}-hint`}>{hint}</FieldHint>}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}

/** Sheet kanan berisi satu formulir; tombol simpan di footer lewat atribut `form` (D263: satu formulir terbuka). */
export function FormSheet({
  open,
  title,
  description,
  formId,
  submitLabel,
  pendingLabel,
  pending,
  onClose,
  footerStart,
  children,
}: {
  open: boolean
  title: string
  description?: React.ReactNode
  formId: string
  submitLabel: string
  pendingLabel: string
  pending: boolean
  onClose: () => void
  footerStart?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Sheet open={open} onOpenChange={(next) => !next && !pending && onClose()}>
      <SheetContent
        className="w-full sm:max-w-lg"
        // Radix memilih (select) isi input pertama saat membuka; ketikan pertama akan menimpa label lama.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          ;(event.currentTarget as HTMLElement).querySelector<HTMLElement>("form input, form textarea, button")?.focus()
        }}
      >
        <SheetHeader className="pr-14">
          <SheetTitle>{title}</SheetTitle>
          {description && <SheetDescription>{description}</SheetDescription>}
        </SheetHeader>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
        {/* Satu baris di semua lebar: tombol bertumpuk di HP memakan ruang formulir. */}
        <SheetFooter className="flex-row flex-wrap justify-end border-t border-border">
          {footerStart}
          <Button variant="outline" size="sm" disabled={pending} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form={formId} size="sm" loading={pending}>
            {pending ? pendingLabel : submitLabel}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

type FieldMap<T extends FieldValues> = Partial<Record<string, { path: Path<T>; label: string }>>

const fieldOf = <T extends FieldValues>(fields: FieldMap<T>, path: string) => fields[path.replace(/^definition\./, "")]

/**
 * Galat server untuk formulir katalog: 422 ke isian (efek), sisanya jadi pesan di atas formulir (dikembalikan).
 * Path persetujuan usulan datang dengan awalan `definition.` (Zod) atau tanpa awalan (helper create di
 * backend), jadi awalannya dibuang. Pesan isian ditulis frontend, karena pesan server memakai nama kolom.
 */
export function useServerError<T extends FieldValues>(error: unknown, fields: FieldMap<T>, setError: UseFormSetError<T>): string | null {
  useEffect(() => {
    if (!(error instanceof ApiError) || error.code !== "VALIDATION_ERROR") return
    const seen = new Set<string>()
    for (const detail of error.details) {
      const field = fieldOf(fields, detail.path)
      if (!field || seen.has(field.path)) continue
      const message = /sudah dipakai/.test(detail.message)
        ? `${field.label} ini sudah dipakai. Pakai ${field.label.toLowerCase()} lain.`
        : /sudah punya atribut berdurasi/.test(detail.message)
          ? "Sub-kategori ini sudah punya isian berdurasi yang aktif"
          : `${field.label} belum sesuai. Periksa lagi isiannya.`
      setError(field.path, { message }, { shouldFocus: seen.size === 0 })
      seen.add(field.path)
    }
  }, [error, fields, setError])
  if (!error) return null
  if (!(error instanceof ApiError)) return getAdminErrorMessage(null)
  const allMapped = error.code === "VALIDATION_ERROR" && error.details.length > 0 && error.details.every((d) => fieldOf(fields, d.path))
  return allMapped ? null : getAdminErrorMessage(error.code)
}

/** Galat formulir di atas isian, difokus saat muncul supaya terbaca pembaca layar. */
export function FormFailure({ message }: { message: string | null }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (message) ref.current?.focus()
  }, [message])
  if (!message) return null
  return (
    <FormAlert tone="destructive" ref={ref}>
      {message}
    </FormAlert>
  )
}

const digits = (value: string) => value.replace(/\D/g, "")
const intOrNull = (value: string) => (value.trim() === "" ? null : Number(value))
const optionalInt = (max: number, label: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= max), `${label} paling besar ${formatAngka(max)}`)

const nameField = z.string().trim().min(2, "Nama minimal 2 karakter").max(100, "Nama paling panjang 100 karakter")
const slugField = z
  .string()
  .trim()
  .min(1, "Isi slug")
  .max(120, "Slug paling panjang 120 karakter")
  .regex(SLUG_PATTERN, "Slug hanya huruf kecil, angka, dan tanda hubung tunggal")
const descriptionField = z.string().trim().max(2000, "Deskripsi paling panjang 2.000 karakter")

/** Slug terisi otomatis dari nama selama admin belum mengubahnya sendiri, hanya saat membuat. */
function useAutoSlug(name: string, enabled: boolean, isSlugDirty: () => boolean, setSlug: (slug: string) => void) {
  useEffect(() => {
    if (enabled && !isSlugDirty()) setSlug(slugify(name))
  }, [enabled, name, isSlugDirty, setSlug])
}

// ---------------------------------------------------------------------------
// Kategori
// ---------------------------------------------------------------------------

const categorySchema = z.object({
  name: nameField,
  slug: slugField,
  description: descriptionField,
  display_order: optionalInt(10_000, "Urutan"),
})
type CategoryValues = z.infer<typeof categorySchema>

const CATEGORY_FIELDS = {
  name: { path: "name", label: "Nama" },
  slug: { path: "slug", label: "Slug" },
  description: { path: "description", label: "Deskripsi" },
  display_order: { path: "display_order", label: "Urutan" },
} as const

export function CategoryForm({
  formId,
  category,
  serverError,
  onValid,
}: {
  formId: string
  category: Category | null
  serverError: unknown
  onValid: (body: Record<string, unknown>) => void
}) {
  const form = useForm<CategoryValues>({
    resolver: zodResolver(categorySchema),
    mode: "onTouched",
    defaultValues: {
      name: category?.name ?? "",
      slug: category?.slug ?? "",
      description: category?.description ?? "",
      display_order: category ? String(category.display_order) : "",
    },
  })
  const { control, register, handleSubmit, setError, formState, getFieldState, setValue } = form
  const failure = useServerError(serverError, CATEGORY_FIELDS, setError)
  useAutoSlug(
    useWatch({ control, name: "name" }),
    category === null,
    useCallback(() => getFieldState("slug").isDirty, [getFieldState]),
    useCallback((slug: string) => setValue("slug", slug), [setValue]),
  )
  const e = formState.errors

  return (
    <form
      id={formId}
      noValidate
      className="flex flex-col gap-5"
      onSubmit={handleSubmit((v) =>
        onValid({
          name: v.name,
          slug: v.slug,
          description: v.description || null,
          ...(v.display_order === "" ? {} : { display_order: Number(v.display_order) }),
          // Usulan D baru (W7b): kategori baru lahir nonaktif, diaktifkan setelah sub-kategorinya siap.
          ...(category ? {} : { is_active: false }),
        }),
      )}
    >
      <FormFailure message={failure} />
      <Field label="Nama" error={e.name?.message}>
        {(p) => <Input {...p} {...register("name")} autoComplete="off" placeholder="Perbaikan Rumah…" />}
      </Field>
      <Field label="Slug" hint="Dipakai di alamat halaman. Huruf kecil, angka, dan tanda hubung." error={e.slug?.message}>
        {(p) => <Input {...p} {...register("slug")} autoComplete="off" spellCheck={false} translate="no" />}
      </Field>
      <Field label="Deskripsi" error={e.description?.message}>
        {(p) => <Textarea {...p} {...register("description")} rows={3} autoComplete="off" />}
      </Field>
      <Field label="Urutan tampil" hint="Angka kecil tampil lebih dulu. Kosongkan untuk bawaan." error={e.display_order?.message}>
        {(p) => <Input {...p} {...register("display_order", { setValueAs: digits })} inputMode="numeric" autoComplete="off" className="tabular-nums sm:w-40" />}
      </Field>
    </form>
  )
}

// ---------------------------------------------------------------------------
// Sub-kategori (juga dipakai persetujuan usulan jenis jasa baru)
// ---------------------------------------------------------------------------

const subcategorySchema = z
  .object({
    name: nameField,
    slug: slugField,
    description: descriptionField,
    suggested_price_min: optionalInt(9_999_999_999, "Harga"),
    suggested_price_max: optionalInt(9_999_999_999, "Harga"),
    estimated_duration_minutes: optionalInt(10_080, "Durasi").refine((v) => v === "" || Number(v) >= 1, "Durasi minimal 1 menit"),
    display_order: optionalInt(10_000, "Urutan"),
  })
  .refine(
    (v) => v.suggested_price_min === "" || v.suggested_price_max === "" || Number(v.suggested_price_min) <= Number(v.suggested_price_max),
    { path: ["suggested_price_max"], message: "Harga tertinggi tidak boleh di bawah harga terendah" },
  )
type SubcategoryValues = z.infer<typeof subcategorySchema>

const SUBCATEGORY_FIELDS = {
  name: { path: "name", label: "Nama" },
  slug: { path: "slug", label: "Slug" },
  description: { path: "description", label: "Deskripsi" },
  suggested_price_min: { path: "suggested_price_min", label: "Harga terendah" },
  suggested_price_max: { path: "suggested_price_max", label: "Harga tertinggi" },
  estimated_duration_minutes: { path: "estimated_duration_minutes", label: "Durasi" },
  display_order: { path: "display_order", label: "Urutan" },
} as const

export interface SubcategoryDraft {
  name: string
  slug?: string
  description?: string | null
  suggested_price_min?: number | null
  suggested_price_max?: number | null
  estimated_duration_minutes?: number | null
  display_order?: number
}

const str = (n: number | null | undefined) => (n == null ? "" : String(n))

export function SubcategoryForm({
  formId,
  initial,
  editing,
  serverError,
  onValid,
}: {
  formId: string
  initial: SubcategoryDraft | null
  /** Saat mengubah, slug tidak lagi diturunkan otomatis dari nama. */
  editing: boolean
  serverError: unknown
  onValid: (body: Record<string, unknown>) => void
}) {
  const form = useForm<SubcategoryValues>({
    resolver: zodResolver(subcategorySchema),
    mode: "onTouched",
    defaultValues: {
      name: initial?.name ?? "",
      slug: initial?.slug ?? (initial ? slugify(initial.name) : ""),
      description: initial?.description ?? "",
      suggested_price_min: str(initial?.suggested_price_min),
      suggested_price_max: str(initial?.suggested_price_max),
      estimated_duration_minutes: str(initial?.estimated_duration_minutes),
      display_order: str(initial?.display_order),
    },
  })
  const { control, register, handleSubmit, setError, formState, getFieldState, setValue } = form
  const failure = useServerError(serverError, SUBCATEGORY_FIELDS, setError)
  useAutoSlug(
    useWatch({ control, name: "name" }),
    !editing,
    useCallback(() => getFieldState("slug").isDirty, [getFieldState]),
    useCallback((slug: string) => setValue("slug", slug), [setValue]),
  )
  const e = formState.errors
  const numeric = { inputMode: "numeric" as const, autoComplete: "off", className: "tabular-nums" }

  return (
    <form
      id={formId}
      noValidate
      className="flex flex-col gap-5"
      onSubmit={handleSubmit((v) =>
        onValid({
          name: v.name,
          slug: v.slug,
          description: v.description || null,
          suggested_price_min: intOrNull(v.suggested_price_min),
          suggested_price_max: intOrNull(v.suggested_price_max),
          estimated_duration_minutes: intOrNull(v.estimated_duration_minutes),
          ...(v.display_order === "" ? {} : { display_order: Number(v.display_order) }),
        }),
      )}
    >
      <FormFailure message={failure} />
      <Field label="Nama" error={e.name?.message}>
        {(p) => <Input {...p} {...register("name")} autoComplete="off" placeholder="Servis AC…" />}
      </Field>
      <Field label="Slug" hint="Dipakai di alamat halaman. Huruf kecil, angka, dan tanda hubung." error={e.slug?.message}>
        {(p) => <Input {...p} {...register("slug")} autoComplete="off" spellCheck={false} translate="no" />}
      </Field>
      <Field label="Deskripsi" error={e.description?.message}>
        {(p) => <Textarea {...p} {...register("description")} rows={3} autoComplete="off" />}
      </Field>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-1.5 text-sm font-medium">Kisaran harga saran (rupiah)</legend>
        <Field label="Terendah" error={e.suggested_price_min?.message}>
          {(p) => <Input {...p} {...register("suggested_price_min", { setValueAs: digits })} {...numeric} placeholder="100000…" />}
        </Field>
        <Field label="Tertinggi" error={e.suggested_price_max?.message}>
          {(p) => <Input {...p} {...register("suggested_price_max", { setValueAs: digits })} {...numeric} placeholder="250000…" />}
        </Field>
      </fieldset>
      <Field
        label="Durasi perkiraan (menit)"
        hint="Nilai awal durasi di formulir jasa penyedia (D90)."
        error={e.estimated_duration_minutes?.message}
      >
        {(p) => <Input {...p} {...register("estimated_duration_minutes", { setValueAs: digits })} {...numeric} className="tabular-nums sm:w-40" />}
      </Field>
      <Field label="Urutan tampil" hint="Angka kecil tampil lebih dulu. Kosongkan untuk bawaan." error={e.display_order?.message}>
        {(p) => <Input {...p} {...register("display_order", { setValueAs: digits })} {...numeric} className="tabular-nums sm:w-40" />}
      </Field>
    </form>
  )
}
