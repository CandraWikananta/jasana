"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useEffect, useId, useRef, useState } from "react"
import { Controller, useForm, useWatch, type Control, type FieldErrors, type UseFormRegister } from "react-hook-form"
import { toast } from "sonner"
import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { applyFormError } from "@/features/account/form-error"
import { Field } from "@/features/admin/components/catalog-forms"
import { describedBy, FieldError, FieldHint } from "@/features/auth/components/field-error"
import { FormAlert } from "@/features/auth/components/form-alert"
import { useCategories, useSubcategories } from "@/features/catalog/queries"
import { useSubcategoryAttributes } from "@/features/orders/queries"
import { ACTION_ICON } from "@/lib/action-icons"
import { ATTRIBUTE_ROLE_LABEL, ATTRIBUTE_TYPE_LABEL, TAXONOMY_REQUEST_TYPE_LABEL } from "@/lib/enum-labels"
import type { TaxonomyRequestType } from "@/types/api/enums"
import { useCategoryOfSubcategory, useSubmitTaxonomyRequest } from "../queries"
import {
  BOOKING_SUGGESTIONS,
  NAME_MAX,
  OPTION_NAME_MAX,
  proposalDefaults,
  proposalFormSchema,
  REQUEST_TYPES,
  TEXT_MAX,
  mapProposalError,
  toTaxonomyRequestBody,
  type BookingSuggestion,
  type ProposalFormValues,
  type ProposalPrefill,
} from "../schemas"

/** Kalimat D74 untuk tiga jalur usulan: penyedia memilih dari masalahnya, bukan dari nama tabel. */
const TYPE_DESCRIPTION: Record<TaxonomyRequestType, string> = {
  NEW_SUBCATEGORY: "Jenis jasaku belum ada sama sekali di katalog.",
  NEW_ATTRIBUTE: "Jenis jasanya ada, tapi ada hal penting yang belum bisa disampaikan pelanggan.",
  NEW_ATTRIBUTE_OPTION: "Isiannya ada, tapi nilai yang kulayani belum ada di daftar pilihan.",
}

export const BOOKING_SUGGESTION_LABEL: Record<BookingSuggestion, string> = {
  SCHEDULED: "Terjadwal",
  AVAILABLE_NOW: "Sekarang",
  BOTH: "Terjadwal dan Sekarang",
}

const NONE = "__belum-tahu__"
const numeric = { inputMode: "numeric", autoComplete: "off", className: "tabular-nums" } as const

/**
 * Formulir usulan di Dialog (usulan D440, menggantikan Sheet D368). Dipasang ulang setiap kali dibuka, jadi selalu
 * mulai bersih (D263). Kepala dan kaki dialog tetap terlihat, isinya digulir.
 */
export function ProposalForm({
  prefill,
  onCancel,
  onSubmitted,
}: {
  prefill: ProposalPrefill | null
  onCancel: () => void
  onSubmitted: () => void
}) {
  const id = useId()
  const [formError, setFormError] = useState<string | null>(null)
  const formErrorRef = useRef<HTMLDivElement>(null)
  const submitRequest = useSubmitTaxonomyRequest()
  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ProposalFormValues>({ resolver: zodResolver(proposalFormSchema), defaultValues: proposalDefaults(prefill) })
  const type = useWatch({ control, name: "request_type" })

  useEffect(() => {
    if (formError) formErrorRef.current?.focus()
  }, [formError])

  const submit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      await submitRequest.mutateAsync(toTaxonomyRequestBody(values))
      toast.success("Usulan terkirim. Admin akan meninjaunya.")
      onSubmitted()
    } catch (error) {
      setFormError(applyFormError(error, mapProposalError, setError))
    }
  })

  return (
    <>
      <DialogHeader>
        <DialogTitle>Buat usulan</DialogTitle>
        <DialogDescription>Admin meninjau usulanmu. Keputusan dan catatannya tampil di halaman Usulan.</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <form id={`${id}-form`} onSubmit={(e) => void submit(e)} noValidate aria-label="Usulan" className="flex flex-col gap-6">
          {formError && (
            <FormAlert tone="destructive" ref={formErrorRef}>
              {formError}
            </FormAlert>
          )}
          <Controller
            control={control}
            name="request_type"
            render={({ field, fieldState }) => (
              <fieldset className="flex flex-col gap-2" aria-describedby={fieldState.error ? `${id}-type-error` : undefined}>
                <legend className="mb-2 text-sm font-medium">Apa yang ingin kamu usulkan?</legend>
                <ChoiceList>
                  {REQUEST_TYPES.map((t, i) => (
                    <ChoiceRow
                      key={t}
                      type="radio"
                      name={`${id}-type`}
                      value={t}
                      checked={field.value === t}
                      onChange={() => field.onChange(t)}
                      title={TAXONOMY_REQUEST_TYPE_LABEL[t]}
                      description={TYPE_DESCRIPTION[t]}
                      inputRef={i === 0 ? field.ref : undefined}
                    />
                  ))}
                </ChoiceList>
                <FieldError id={`${id}-type-error`} message={fieldState.error?.message} />
              </fieldset>
            )}
          />
  
          {type === "NEW_SUBCATEGORY" && <SubcategoryFields control={control} register={register} errors={errors} />}
          {(type === "NEW_ATTRIBUTE" || type === "NEW_ATTRIBUTE_OPTION") && (
            <ContextFields
              control={control}
              errors={errors}
              withAttribute={type === "NEW_ATTRIBUTE_OPTION"}
              onCategory={(next) => {
                setValue("category_id", next)
                setValue("subcategory_id", "")
                setValue("attribute_key", "")
              }}
              onSubcategory={() => setValue("attribute_key", "")}
            />
          )}
          {type === "NEW_ATTRIBUTE" && <AttributeFields control={control} register={register} errors={errors} />}
          {type === "NEW_ATTRIBUTE_OPTION" && (
            <>
              <Field label="Nilai baru" hint="Tulis persis seperti yang biasa dipakai pelanggan." error={errors.proposed_name?.message}>
                {(p) => <Input {...p} {...register("proposed_name")} maxLength={OPTION_NAME_MAX} autoComplete="off" placeholder="Misalnya Sofa L…" />}
              </Field>
              <Field label="Alasan (opsional)" error={errors.reason?.message}>
                {(p) => <Textarea {...p} {...register("reason")} rows={3} maxLength={TEXT_MAX} autoComplete="off" />}
              </Field>
            </>
          )}
        </form>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
          Batal
        </Button>
        <Button icon={ACTION_ICON.kirim} type="submit" form={`${id}-form`} loading={isSubmitting}>
          {isSubmitting ? "Mengirim…" : "Kirim usulan"}
        </Button>
      </DialogFooter>
    </>
  )
}

type Parts = { control: Control<ProposalFormValues>; register: UseFormRegister<ProposalFormValues>; errors: FieldErrors<ProposalFormValues> }

/** NEW_SUBCATEGORY: jawaban ini dipakai admin menyusun isian jenis jasa baru (D74, register 4B). */
function SubcategoryFields({ control, register, errors }: Parts) {
  const categories = useCategories()
  return (
    <>
      <Controller
        control={control}
        name="category_id"
        render={({ field, fieldState }) => (
          <SelectField
            label="Kategori"
            hint="Kategori yang paling dekat dengan jenis jasamu."
            value={field.value}
            onChange={field.onChange}
            triggerRef={field.ref}
            error={fieldState.error?.message}
            loading={categories.isPending}
            failed={categories.isError}
            onRetry={() => void categories.refetch()}
            placeholder="Pilih kategori"
            options={(categories.data?.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
          />
        )}
      />
      <Field label="Nama jenis jasa" error={errors.proposed_name?.message}>
        {(p) => <Input {...p} {...register("proposed_name")} maxLength={NAME_MAX} autoComplete="off" placeholder="Misalnya Servis Mesin Jahit…" />}
      </Field>
      <Field label="Pekerjaan yang dilakukan" hint="Apa saja yang dikerjakan dari datang sampai selesai." error={errors.work_description?.message}>
        {(p) => <Textarea {...p} {...register("work_description")} rows={4} maxLength={TEXT_MAX} autoComplete="off" />}
      </Field>
      <fieldset className="flex flex-col gap-4 border-t border-border pt-6">
        <legend className="float-left mb-1 text-base font-semibold">Bantu admin menyusun isiannya</legend>
        <p className="text-sm text-muted-foreground">Semuanya opsional, tapi makin lengkap makin cepat jenis jasanya siap dipakai.</p>
        <Field label="Yang memengaruhi harga" hint="Misalnya ukuran, jumlah unit, atau tingkat kerusakan." error={errors.price_factors?.message}>
          {(p) => <Textarea {...p} {...register("price_factors")} rows={3} maxLength={TEXT_MAX} autoComplete="off" />}
        </Field>
        <Field label="Yang biasa ditanyakan pelanggan sebelum memesan" error={errors.common_questions?.message}>
          {(p) => <Textarea {...p} {...register("common_questions")} rows={3} maxLength={TEXT_MAX} autoComplete="off" />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Lama pengerjaan tersingkat (menit)" error={errors.duration_min_minutes?.message}>
            {(p) => <Input {...p} {...register("duration_min_minutes")} {...numeric} />}
          </Field>
          <Field label="Lama pengerjaan terlama (menit)" error={errors.duration_max_minutes?.message}>
            {(p) => <Input {...p} {...register("duration_max_minutes")} {...numeric} />}
          </Field>
          <Field label="Harga pasar terendah (rupiah)" error={errors.market_price_min?.message}>
            {(p) => <Input {...p} {...register("market_price_min")} {...numeric} placeholder="100000…" />}
          </Field>
          <Field label="Harga pasar tertinggi (rupiah)" error={errors.market_price_max?.message}>
            {(p) => <Input {...p} {...register("market_price_max")} {...numeric} placeholder="250000…" />}
          </Field>
        </div>
        <Controller
          control={control}
          name="booking_mode_suggestion"
          render={({ field }) => (
            <SelectField
              label="Cara pesan yang cocok"
              value={field.value}
              onChange={field.onChange}
              triggerRef={field.ref}
              noneLabel="Belum tahu"
              options={BOOKING_SUGGESTIONS.map((m) => ({ value: m, label: BOOKING_SUGGESTION_LABEL[m] }))}
            />
          )}
        />
        <Field label="Alasan" error={errors.reason?.message}>
          {(p) => <Textarea {...p} {...register("reason")} rows={3} maxLength={TEXT_MAX} autoComplete="off" />}
        </Field>
      </fieldset>
    </>
  )
}

/** Kategori, sub-kategori, dan (untuk nilai pilihan) isian. Hanya yang aktif, sama dengan editor jasa. */
function ContextFields({
  control,
  errors,
  withAttribute,
  onCategory,
  onSubcategory,
}: {
  control: Control<ProposalFormValues>
  errors: FieldErrors<ProposalFormValues>
  withAttribute: boolean
  onCategory: (id: string) => void
  onSubcategory: () => void
}) {
  const [categoryId, subcategoryId, attributeKey] = useWatch({ control, name: ["category_id", "subcategory_id", "attribute_key"] })
  // Tautan dari editor jasa hanya membawa sub-kategori; kategorinya dicari, tanpa ditulis ke formulir.
  const resolved = useCategoryOfSubcategory(!categoryId && subcategoryId ? subcategoryId : undefined)
  const shownCategory = categoryId || resolved || ""
  const categories = useCategories()
  const subcategories = useSubcategories(shownCategory || undefined)
  const attributes = useSubcategoryAttributes(subcategoryId || undefined)
  const choosable = (attributes.data ?? []).filter((a) => a.data_type === "SELECT" || a.data_type === "MULTISELECT")
  const picked = choosable.find((a) => a.attribute_key === attributeKey)
  const existingOptions = picked?.options?.filter((o) => o.is_active).map((o) => o.value) ?? []

  return (
    <>
      <SelectField
        label="Kategori"
        value={shownCategory}
        onChange={onCategory}
        loading={categories.isPending || resolved === undefined}
        failed={categories.isError}
        onRetry={() => void categories.refetch()}
        placeholder="Pilih kategori"
        options={(categories.data?.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
      />
      <Controller
        control={control}
        name="subcategory_id"
        render={({ field, fieldState }) => (
          <SelectField
            label="Sub-kategori"
            value={field.value}
            onChange={(next) => {
              field.onChange(next)
              onSubcategory()
            }}
            triggerRef={field.ref}
            error={fieldState.error?.message}
            disabled={!shownCategory}
            loading={Boolean(shownCategory) && subcategories.isPending}
            failed={subcategories.isError}
            onRetry={() => void subcategories.refetch()}
            placeholder={shownCategory ? "Pilih sub-kategori" : "Pilih kategori dulu"}
            options={(subcategories.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
          />
        )}
      />
      {!withAttribute && subcategoryId && attributes.data && (
        <ExistingList
          title="Isian yang sudah ada"
          empty="Sub-kategori ini belum punya isian."
          items={attributes.data.map((a) => `${a.label} (${ATTRIBUTE_ROLE_LABEL[a.attribute_role]})`)}
        />
      )}
      {withAttribute && (
        <>
          <Controller
            control={control}
            name="attribute_key"
            render={({ field, fieldState }) => (
              <SelectField
                label="Isian"
                hint={
                  subcategoryId && attributes.data && choosable.length === 0
                    ? "Sub-kategori ini belum punya isian berdaftar pilihan. Usulkan isian baru saja."
                    : "Hanya isian yang punya daftar pilihan."
                }
                value={field.value}
                onChange={field.onChange}
                triggerRef={field.ref}
                error={fieldState.error?.message ?? errors.attribute_key?.message}
                disabled={!subcategoryId || choosable.length === 0}
                loading={Boolean(subcategoryId) && attributes.isPending}
                failed={attributes.isError}
                onRetry={() => void attributes.refetch()}
                placeholder={subcategoryId ? "Pilih isian" : "Pilih sub-kategori dulu"}
                options={choosable.map((a) => ({ value: a.attribute_key, label: a.label }))}
              />
            )}
          />
          {picked && <ExistingList title="Pilihan yang sudah ada" empty="Isian ini belum punya nilai pilihan." items={existingOptions} />}
        </>
      )}
    </>
  )
}

/** NEW_ATTRIBUTE: alasan wajib, penentu utama diterima atau tidak (D74, taxonomy.schema.ts). */
function AttributeFields({ control, register, errors }: Parts) {
  return (
    <>
      <Field label="Nama isian" error={errors.proposed_name?.message}>
        {(p) => <Input {...p} {...register("proposed_name")} maxLength={NAME_MAX} autoComplete="off" placeholder="Misalnya Jenis kain…" />}
      </Field>
      <Field
        label="Kenapa isian ini dibutuhkan"
        hint="Ceritakan apa yang perlu diketahui sebelum datang, dan apa jadinya kalau pelanggan tidak bisa menyampaikannya."
        error={errors.reason?.message}
      >
        {(p) => <Textarea {...p} {...register("reason")} rows={4} maxLength={TEXT_MAX} autoComplete="off" />}
      </Field>
      <fieldset className="flex flex-col gap-4 border-t border-border pt-6">
        <legend className="float-left mb-1 text-base font-semibold">Gambaran isiannya</legend>
        <p className="text-sm text-muted-foreground">Opsional. Admin yang menentukan bentuk akhirnya.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={control}
            name="proposed_role"
            render={({ field }) => (
              <SelectField
                label="Dipakai untuk"
                value={field.value}
                onChange={field.onChange}
                triggerRef={field.ref}
                noneLabel="Belum tahu"
                options={(["SPEC", "OPTION"] as const).map((r) => ({ value: r, label: ATTRIBUTE_ROLE_LABEL[r] }))}
              />
            )}
          />
          <Controller
            control={control}
            name="proposed_data_type"
            render={({ field }) => (
              <SelectField
                label="Bentuk jawaban"
                value={field.value}
                onChange={field.onChange}
                triggerRef={field.ref}
                noneLabel="Belum tahu"
                options={(Object.keys(ATTRIBUTE_TYPE_LABEL) as (keyof typeof ATTRIBUTE_TYPE_LABEL)[]).map((t) => ({
                  value: t,
                  label: ATTRIBUTE_TYPE_LABEL[t],
                }))}
              />
            )}
          />
          <Controller
            control={control}
            name="affects_price"
            render={({ field }) => (
              <SelectField
                label="Memengaruhi harga"
                value={field.value}
                onChange={field.onChange}
                triggerRef={field.ref}
                noneLabel="Belum tahu"
                options={[
                  { value: "ya", label: "Ya" },
                  { value: "tidak", label: "Tidak" },
                ]}
              />
            )}
          />
        </div>
        <Field label="Contoh nilainya" hint="Kalau jawabannya dipilih dari daftar, tulis nilai-nilainya." error={errors.proposed_options?.message}>
          {(p) => <Textarea {...p} {...register("proposed_options")} rows={3} maxLength={TEXT_MAX} autoComplete="off" />}
        </Field>
      </fieldset>
    </>
  )
}

function ExistingList({ title, empty, items }: { title: string; empty: string; items: string[] }) {
  return (
    <div className="flex flex-col gap-1 rounded-md bg-muted p-3 text-sm">
      <p className="font-medium">{title}</p>
      <p className="break-words text-muted-foreground text-pretty">{items.length === 0 ? empty : items.join(", ")}</p>
    </div>
  )
}

/**
 * Select berlabel. `noneLabel` menambah butir "Belum tahu" untuk isian opsional, karena Radix Select tidak
 * bisa dikosongkan lagi setelah dipilih.
 */
function SelectField({
  label,
  hint,
  value,
  onChange,
  options,
  placeholder = "Belum tahu",
  noneLabel,
  error,
  disabled,
  loading,
  failed,
  onRetry,
  triggerRef,
}: {
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
  placeholder?: string
  noneLabel?: string
  error?: string
  disabled?: boolean
  loading?: boolean
  failed?: boolean
  onRetry?: () => void
  triggerRef?: React.Ref<HTMLButtonElement>
}) {
  const id = useId()
  // Nilai yang tidak ada di daftar (prefill basi, isian nonaktif) tidak ditampilkan sebagai terpilih.
  const known = value && options.some((o) => o.value === value) ? value : noneLabel && !value ? NONE : undefined
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <Select value={known} onValueChange={(next) => onChange(next === NONE ? "" : next)} disabled={disabled || loading || failed}>
        <SelectTrigger
          id={id}
          ref={triggerRef}
          className="w-full"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(hint && `${id}-hint`, error && `${id}-error`)}
        >
          <SelectValue placeholder={failed ? `${label} gagal dimuat` : loading ? "Memuat…" : placeholder} />
        </SelectTrigger>
        <SelectContent>
          {noneLabel && <SelectItem value={NONE}>{noneLabel}</SelectItem>}
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {failed && onRetry && (
        <Button icon={ACTION_ICON.ulangi} type="button" variant="outline" size="sm" className="self-start" onClick={onRetry}>
          Coba lagi
        </Button>
      )}
      {hint && <FieldHint id={`${id}-hint`}>{hint}</FieldHint>}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}
