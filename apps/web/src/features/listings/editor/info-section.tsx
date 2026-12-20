"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import Link from "next/link"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { Controller, useForm, useWatch, type Resolver } from "react-hook-form"
import { toast } from "sonner"
import { AttributeFields } from "@/components/shared/attribute-fields"
import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { applyFormError } from "@/features/account/form-error"
import { describedBy, FieldError, FieldHint } from "@/features/auth/components/field-error"
import { FormAlert } from "@/features/auth/components/form-alert"
import { keepFieldFocus } from "@/features/auth/keep-field-focus"
import { toSpecDraft, type SpecDraft } from "@/features/catalog/attribute-values"
import { useCategories, useSubcategories } from "@/features/catalog/queries"
import { useSubcategoryAttributes } from "@/features/orders/queries"
import { proposalHref } from "@/features/taxonomy/schemas"
import { amountOf, digitsOnly } from "@/features/wallet/withdrawal"
import { ACTION_ICON } from "@/lib/action-icons"
import { PRICE_UNIT_SUFFIX } from "@/lib/enum-labels"
import { formatAngka, formatRupiah } from "@/lib/format"
import { BOOKING_MODE_META } from "@/lib/order-status"
import type { Attribute } from "@/types/api/catalog"
import type { OwnerListing } from "@/types/api/listing"
import { createListing, updateListing } from "../api"
import {
  DESCRIPTION_COUNTER_FROM,
  DESCRIPTION_MAX,
  DURATION_MAX,
  DURATION_MIN,
  emptyInfoValues,
  infoFormSchema,
  mapInfoFormError,
  toCreateBody,
  toInfoFormValues,
  toUpdatePatch,
  type InfoFormValues,
} from "./listing-schemas"
import { useRegisterSave, useReportDirty } from "./unsaved-guard"

const MODE_DESCRIPTION = {
  SCHEDULED: "Pelanggan memilih tanggal dan jam kedatangan.",
  AVAILABLE_NOW: "Pelanggan minta dikerjakan segera. Tawarannya masuk ke pekerja yang sedang aktif.",
} as const

const NO_SPEC: SpecDraft = { values: {}, stale: {}, droppedKeys: [] }

type Props =
  | { mode: "create"; onSaved: (listing: OwnerListing) => void | Promise<void> }
  | {
      mode: "edit"
      listing: OwnerListing
      /** null: sub-kategorinya sudah dinonaktifkan admin, Spesifikasi tidak bisa diubah. */
      defs: Attribute[] | null
      onSaved: (listing: OwnerListing) => void | Promise<void>
    }

/**
 * Info jasa (PRD Frontend 5.9 bagian 1 sampai 3, usulan D358): jenis jasa, info dasar, dan Spesifikasi dalam
 * satu formulir. Di /usaha/jasa/baru menjadi POST (DRAFT); di editor menjadi PATCH berisi yang berubah saja.
 */
export function InfoSection(props: Props) {
  const id = useId()
  const create = props.mode === "create"
  const editListing = props.mode === "edit" ? props.listing : null
  const editDefs = props.mode === "edit" ? props.defs : null
  const [formError, setFormError] = useState<string | null>(null)
  const formErrorRef = useRef<HTMLDivElement>(null)

  const draft = useMemo(() => (editListing && editDefs ? toSpecDraft(editDefs, editListing.attributes) : NO_SPEC), [editListing, editDefs])
  const defaultValues = useMemo(
    () => (editListing ? toInfoFormValues(editListing, editDefs ?? []) : emptyInfoValues()),
    [editListing, editDefs],
  )

  // Definisi isian: di editor dari pemanggil, di halaman baru dari sub-kategori yang dipilih.
  const [pickedSubcategory, setPickedSubcategory] = useState<string | undefined>(undefined)
  const attributes = useSubcategoryAttributes(create ? pickedSubcategory : undefined)
  const defs = useMemo(() => (create ? (attributes.data ?? []) : (editDefs ?? [])), [create, attributes.data, editDefs])
  const specAvailable = create ? attributes.data !== undefined : editDefs !== null

  // Spesifikasi ikut dikirim (dan divalidasi) kalau diubah, atau kalau masih ada isian lama yang harus dibuang.
  const specChanged = (values: InfoFormValues) =>
    create || (specAvailable && (draft.droppedKeys.length > 0 || JSON.stringify(values.attributes) !== JSON.stringify(defaultValues.attributes)))
  const resolver: Resolver<InfoFormValues> = (values, context, options) =>
    zodResolver(infoFormSchema(defs, { validateSpec: specChanged(values) }))(values, context, options)

  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<InfoFormValues>({ resolver, mode: "onTouched", defaultValues })
  useReportDirty("info", isDirty)

  const description = useWatch({ control, name: "description" })
  const categoryId = useWatch({ control, name: "category_id" })
  const categories = useCategories(create)
  const subcategories = useSubcategories(create && categoryId ? categoryId : undefined)
  const subcategory = subcategories.data?.find((s) => s.id === pickedSubcategory)

  // Sub-kategori baru dipilih: nilai Spesifikasi diganti nilai kosong dari definisinya, setelah definisinya termuat.
  useEffect(() => {
    if (create && attributes.data) setValue("attributes", toSpecDraft(attributes.data, {}).values)
  }, [create, attributes.data, setValue])

  useEffect(() => {
    if (formError) formErrorRef.current?.focus()
  }, [formError])

  /** true kalau tersimpan atau tidak ada yang perlu disimpan; dipakai tombol Simpan dan "Simpan dan lanjut" (R5). */
  async function save(values: InfoFormValues): Promise<boolean> {
    setFormError(null)
    try {
      if (props.mode === "create") {
        await props.onSaved(await createListing(toCreateBody(values, defs)))
        return true
      }
      const patch = toUpdatePatch(values, props.listing, defs, specChanged(values))
      if (Object.keys(patch).length === 0) {
        toast("Belum ada perubahan untuk disimpan.")
        return true
      }
      await props.onSaved(await updateListing(props.listing.id, patch))
      toast.success("Info jasa disimpan.")
      return true
    } catch (error) {
      setFormError(applyFormError(error, mapInfoFormError, setError))
      return false
    }
  }
  const submit = handleSubmit(async (values) => {
    await save(values)
  })
  useRegisterSave("info", async () => {
    // handleSubmit tidak mengembalikan hasil, dan isian tidak valid tidak memanggil save sama sekali.
    let ok = false
    await handleSubmit(async (values) => {
      ok = await save(values)
    })()
    return ok
  })

  const priceSuffix = editListing ? PRICE_UNIT_SUFFIX[editListing.price_unit] : ""
  const suggested =
    subcategory?.suggested_price_min != null && subcategory.suggested_price_max != null
      ? `Kisaran yang umum untuk ${subcategory.name}: ${formatRupiah(subcategory.suggested_price_min)} sampai ${formatRupiah(subcategory.suggested_price_max)}.`
      : null

  return (
    <form
      onSubmit={submit}
      onMouseDown={keepFieldFocus}
      noValidate
      aria-label="Info jasa"
      aria-describedby={formError ? `${id}-form` : undefined}
      className="flex flex-col gap-8"
    >
      {formError && (
        <FormAlert tone="destructive" id={`${id}-form`} ref={formErrorRef}>
          {formError}
        </FormAlert>
      )}

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-5 text-h3 font-semibold">Jenis jasa</legend>
        {create ? (
          <>
            <Controller
              control={control}
              name="category_id"
              render={({ field }) => (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${id}-category`} className="text-sm font-medium">
                    Kategori
                  </label>
                  <Select
                    value={field.value || undefined}
                    onValueChange={(next) => {
                      field.onChange(next)
                      setPickedSubcategory(undefined)
                      setValue("subcategory_id", "")
                      setValue("attributes", {})
                    }}
                    disabled={!categories.data}
                  >
                    <SelectTrigger id={`${id}-category`} ref={field.ref} className="sm:max-w-sm">
                      <SelectValue placeholder={categories.isError ? "Kategori gagal dimuat" : "Pilih kategori"} />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.data?.data.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {categories.isError && (
                    <Button icon={ACTION_ICON.ulangi} type="button" variant="outline" size="sm" className="self-start" onClick={() => void categories.refetch()}>
                      Coba lagi
                    </Button>
                  )}
                </div>
              )}
            />
            <Controller
              control={control}
              name="subcategory_id"
              render={({ field, fieldState }) => (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${id}-subcategory`} className="text-sm font-medium">
                    Sub-kategori
                  </label>
                  <Select
                    value={field.value || undefined}
                    onValueChange={(next) => {
                      field.onChange(next)
                      field.onBlur()
                      setPickedSubcategory(next)
                      const picked = subcategories.data?.find((s) => s.id === next)
                      // D90: lama pengerjaan bawaan dari sub-kategori, kalau ada dan belum diisi.
                      if (picked?.estimated_duration_minutes && !getValues("estimated_duration_minutes")) {
                        setValue("estimated_duration_minutes", String(picked.estimated_duration_minutes))
                      }
                    }}
                    disabled={!categoryId || !subcategories.data}
                  >
                    <SelectTrigger
                      id={`${id}-subcategory`}
                      ref={field.ref}
                      className="sm:max-w-sm"
                      aria-invalid={fieldState.error ? true : undefined}
                      aria-describedby={describedBy(`${id}-subcategory-hint`, fieldState.error && `${id}-subcategory-error`)}
                    >
                      <SelectValue placeholder={categoryId ? "Pilih sub-kategori" : "Pilih kategori dulu"} />
                    </SelectTrigger>
                    <SelectContent>
                      {subcategories.data?.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldHint id={`${id}-subcategory-hint`}>
                    Tidak bisa diganti setelah jasa dibuat. Jenis jasamu tidak ada?{" "}
                    <Link
                      href={proposalHref({ request_type: "NEW_SUBCATEGORY", category_id: categoryId || undefined })}
                      className="font-medium text-brand-strong underline underline-offset-3 hover:text-brand-subtle-foreground">
                      Usulkan jenis jasa
                    </Link>
                  </FieldHint>
                  <FieldError id={`${id}-subcategory-error`} message={fieldState.error?.message} />
                </div>
              )}
            />
          </>
        ) : (
          <div className="flex flex-col gap-1">
            <p className="text-base font-medium">{editListing?.subcategory.name}</p>
            <p className="text-sm text-muted-foreground">Jenis jasa tidak bisa diganti setelah jasa dibuat.</p>
          </div>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-5 text-h3 font-semibold">Info dasar</legend>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-title`} className="text-sm font-medium">
            Judul
          </label>
          <Input
            id={`${id}-title`}
            autoComplete="off"
            aria-invalid={errors.title ? true : undefined}
            aria-describedby={describedBy(`${id}-title-hint`, errors.title && `${id}-title-error`)}
            {...register("title")}
          />
          <FieldHint id={`${id}-title-hint`}>Tampil di hasil pencarian. Sebut pekerjaannya dengan jelas.</FieldHint>
          <FieldError id={`${id}-title-error`} message={errors.title?.message} />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-description`} className="text-sm font-medium">
            Deskripsi (opsional)
          </label>
          <Textarea
            id={`${id}-description`}
            rows={5}
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={describedBy(`${id}-description-hint`, errors.description && `${id}-description-error`)}
            {...register("description")}
          />
          <div className="flex items-start justify-between gap-3">
            <FieldHint id={`${id}-description-hint`}>Yang dikerjakan, yang perlu disiapkan pelanggan, dan yang tidak termasuk.</FieldHint>
            {description.length >= DESCRIPTION_COUNTER_FROM && (
              <span className="shrink-0 text-sm text-muted-foreground tabular-nums" aria-live="polite">
                {formatAngka(description.length)}/{formatAngka(DESCRIPTION_MAX)}
              </span>
            )}
          </div>
          <FieldError id={`${id}-description-error`} message={errors.description?.message} />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Controller
            control={control}
            name="price"
            render={({ field, fieldState }) => (
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${id}-price`} className="text-sm font-medium">
                  Harga dasar
                </label>
                <Input
                  id={`${id}-price`}
                  ref={field.ref}
                  name={field.name}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  className="tabular-nums"
                  value={field.value ? formatRupiah(amountOf(digitsOnly(field.value))) : ""}
                  onChange={(event) => field.onChange(digitsOnly(event.target.value))}
                  onBlur={field.onBlur}
                  aria-invalid={fieldState.error ? true : undefined}
                  aria-describedby={describedBy(`${id}-price-hint`, fieldState.error && `${id}-price-error`)}
                />
                <FieldHint id={`${id}-price-hint`}>
                  {priceSuffix ? `Satuan harga ${priceSuffix.replace("/ ", "per ")}, tidak bisa diubah di sini. ` : ""}
                  Harga mulai, sebelum tambahan dari Pilihan. {suggested}
                </FieldHint>
                <FieldError id={`${id}-price-error`} message={fieldState.error?.message} />
              </div>
            )}
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-duration`} className="text-sm font-medium">
              Lama pengerjaan (menit)
            </label>
            <Input
              id={`${id}-duration`}
              inputMode="numeric"
              autoComplete="off"
              className="tabular-nums"
              aria-invalid={errors.estimated_duration_minutes ? true : undefined}
              aria-describedby={describedBy(`${id}-duration-hint`, errors.estimated_duration_minutes && `${id}-duration-error`)}
              {...register("estimated_duration_minutes", { setValueAs: (v: string) => digitsOnly(v) })}
            />
            <FieldHint id={`${id}-duration-hint`}>
              {DURATION_MIN} sampai {DURATION_MAX} menit. Dipakai untuk mencegah jadwal pekerja bertabrakan.
            </FieldHint>
            <FieldError id={`${id}-duration-error`} message={errors.estimated_duration_minutes?.message} />
          </div>
        </div>

        <fieldset aria-describedby={errors.supports_scheduled ? `${id}-mode-error` : undefined} className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Cara pesan yang dilayani</legend>
          <ChoiceList>
            {(["SCHEDULED", "AVAILABLE_NOW"] as const).map((mode, index) => {
              const name = mode === "SCHEDULED" ? "supports_scheduled" : "supports_available_now"
              return (
                <Controller
                  key={mode}
                  control={control}
                  name={name}
                  render={({ field }) => (
                    <ChoiceRow
                      type="checkbox"
                      name={field.name}
                      value="ya"
                      checked={field.value}
                      onChange={(on) => {
                        field.onChange(on)
                        field.onBlur()
                      }}
                      title={BOOKING_MODE_META[mode].label}
                      description={MODE_DESCRIPTION[mode]}
                      inputRef={index === 0 ? field.ref : undefined}
                    />
                  )}
                />
              )
            })}
          </ChoiceList>
          <FieldError id={`${id}-mode-error`} message={errors.supports_scheduled?.message} />
        </fieldset>
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-1 text-h3 font-semibold">Spesifikasi</legend>
        <p className="text-sm text-muted-foreground">Keterangan jasamu yang dibaca pelanggan. Tidak mengubah harga.</p>
        <SpecBody
          create={create}
          picked={pickedSubcategory !== undefined}
          loading={create && attributes.isPending && pickedSubcategory !== undefined}
          failed={create && attributes.isError}
          onRetry={() => void attributes.refetch()}
          specAvailable={specAvailable}
          defs={defs}
          draft={draft}
        >
          <AttributeFields
            control={control}
            defs={defs}
            stale={draft.stale}
            after={(def) => {
              const subcategoryId = create ? pickedSubcategory : editListing?.subcategory.id
              if (!subcategoryId || (def.data_type !== "SELECT" && def.data_type !== "MULTISELECT")) return null
              // Usulan D399 (H230): Spesifikasi berdaftar pilihan juga bisa diusulkan nilainya, seperti isian
              // Pilihan (D368). Backend menerima NEW_ATTRIBUTE_OPTION untuk isian SELECT/MULTISELECT apa pun perannya.
              return (
                <p className="text-sm text-muted-foreground">
                  Nilai yang kamu butuhkan belum ada?{" "}
                  <Link
                    href={proposalHref({ request_type: "NEW_ATTRIBUTE_OPTION", subcategory_id: subcategoryId, attribute_key: def.attribute_key })}
                    className="font-medium text-brand-strong underline underline-offset-3 hover:text-brand-subtle-foreground"
                  >
                    Usulkan pilihan<span className="sr-only"> untuk {def.label}</span>
                  </Link>
                </p>
              )
            }}
          />
        </SpecBody>
      </fieldset>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button icon={ACTION_ICON.simpan} type="submit" size="lg" loading={isSubmitting}>
          {isSubmitting ? "Menyimpan…" : create ? "Simpan sebagai draf" : "Simpan info jasa"}
        </Button>
      </div>
    </form>
  )
}

function SpecBody({
  create,
  picked,
  loading,
  failed,
  onRetry,
  specAvailable,
  defs,
  draft,
  children,
}: {
  create: boolean
  picked: boolean
  loading: boolean
  failed: boolean
  onRetry: () => void
  specAvailable: boolean
  defs: Attribute[]
  draft: SpecDraft
  children: React.ReactNode
}) {
  if (create && !picked) return <p className="text-sm text-muted-foreground">Pilih jenis jasa dulu. Isiannya mengikuti jenis jasa.</p>
  if (loading) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true" aria-label="Memuat isian Spesifikasi">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-28 w-full rounded-lg" />
      </div>
    )
  }
  if (failed) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">Isian Spesifikasi gagal dimuat.</p>
        <Button icon={ACTION_ICON.ulangi} type="button" variant="outline" size="sm" onClick={onRetry}>
          Coba lagi
        </Button>
      </div>
    )
  }
  if (!specAvailable) return <p className="text-sm text-muted-foreground">Jenis jasa ini sedang dinonaktifkan admin, jadi Spesifikasi tidak bisa diubah.</p>
  if (!defs.some((d) => d.attribute_role === "SPEC" && d.is_active)) {
    return <p className="text-sm text-muted-foreground">Jenis jasa ini tidak punya isian Spesifikasi.</p>
  }
  return (
    <>
      {draft.droppedKeys.length > 0 && (
        <p className="text-sm text-muted-foreground">Ada isian lama yang sudah tidak dipakai. Isian itu dihapus saat info jasa disimpan.</p>
      )}
      {children}
    </>
  )
}
