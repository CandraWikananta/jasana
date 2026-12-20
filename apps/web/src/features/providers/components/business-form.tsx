"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useEffect, useId, useRef, useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { MapPicker } from "@/components/shared/map-picker"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { applyFormError } from "@/features/account/form-error"
import { describedBy, FieldError, FieldHint } from "@/features/auth/components/field-error"
import { FormAlert } from "@/features/auth/components/form-alert"
import { keepFieldFocus } from "@/features/auth/keep-field-focus"
import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"
import { PROVIDER_TYPE_OWNER_LABEL } from "@/lib/enum-labels"
import { cn } from "@/lib/utils"
import { formatAngka } from "@/lib/format"
import type { Point } from "@/lib/geo"
import type { ProviderType } from "@/types/api/provider"
import {
  BIO_COUNTER_FROM,
  BIO_MAX,
  businessFormSchema,
  mapBusinessFormError,
  type BusinessFormValues,
} from "../schemas"

const TYPE_DESCRIPTION: Record<ProviderType, string> = {
  INDIVIDUAL: "Kamu sendiri yang mengerjakan setiap pesanan. Dokumen: KTP dan swafoto dengan KTP.",
  BUSINESS: "Kamu bisa menerima pekerja dan menugaskan mereka. Dokumen: KTP, swafoto dengan KTP, serta NPWP atau izin usaha.",
}

/**
 * Data usaha untuk POST /providers/apply (langkah 1 pendaftaran) dan PATCH /providers/me (/usaha/profil).
 * Tipe usaha hanya dipilih saat mendaftar (D46); sesudah terverifikasi berubah lewat pengajuan naik tipe (D47).
 * Lokasi basis dan radius wajib walau opsional di backend (usulan D350).
 *
 * `part` (usulan D434, R5): pendaftaran dibagi dua langkah dengan SATU instance formulir. "type" hanya tipe usaha
 * dan tombol Lanjut tanpa panggilan API; "profile" sisanya dan tombol kirim. Isian bagian yang tidak tampil tetap
 * disimpan react-hook-form (shouldUnregister false), jadi tidak hilang saat bolak-balik.
 */
export function BusinessForm({
  defaultValues,
  chooseType,
  onSubmit,
  submitLabel,
  pendingLabel,
  onCancel,
  areaNote,
  ariaLabel,
  submitOnlyWhenDirty = false,
  part,
  onNext,
  onBack,
}: {
  defaultValues: BusinessFormValues
  /** true di pendaftaran; di profil tipe usaha tetap dan tidak ditampilkan di formulir ini. */
  chooseType: boolean
  /** Melempar galat API; galat 422 dipetakan ke isian, sisanya tampil di atas formulir. */
  onSubmit: (values: BusinessFormValues, point: Point) => Promise<void>
  submitLabel: string
  pendingLabel: string
  onCancel?: () => void
  /** Keterangan dampak di atas lokasi dan radius (profil, D98). */
  areaNote?: React.ReactNode
  ariaLabel: string
  /**
   * Usulan D395 (H220): di /usaha/profil formulir selalu terbuka, jadi tombol simpan baru tampil setelah ada
   * isian yang berubah. Tanpa itu, saat formulir naik tipe dibuka ada dua tombol utama sekaligus (P2).
   */
  submitOnlyWhenDirty?: boolean
  /** Bagian yang tampil di pendaftaran bertahap; tanpa nilai berarti seluruh formulir. */
  part?: "type" | "profile"
  /** Langkah tipe usaha valid, lanjut ke profil. */
  onNext?: () => void
  /** Kembali dari profil ke tipe usaha. */
  onBack?: () => void
}) {
  const id = useId()
  const [formError, setFormError] = useState<string | null>(null)
  const formErrorRef = useRef<HTMLDivElement>(null)

  const {
    control,
    register,
    handleSubmit,
    setError,
    trigger,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<BusinessFormValues>({
    resolver: zodResolver(businessFormSchema),
    mode: "onTouched",
    defaultValues,
  })
  const type = useWatch({ control, name: "provider_type" })
  const bio = useWatch({ control, name: "bio" })

  useEffect(() => {
    if (formError) formErrorRef.current?.focus()
  }, [formError])

  const submit = handleSubmit(async (values) => {
    if (!values.point) return
    setFormError(null)
    try {
      await onSubmit(values, values.point)
    } catch (error) {
      setFormError(applyFormError(error, mapBusinessFormError, setError))
    }
  })

  const nameOptional = type !== "BUSINESS"
  const showType = chooseType && part !== "profile"
  const showProfile = part !== "type"

  async function next() {
    if (await trigger("provider_type", { shouldFocus: true })) onNext?.()
  }

  return (
    <form
      // Enter di langkah tipe usaha sama dengan Lanjut: belum ada yang dikirim ke server.
      onSubmit={
        part === "type"
          ? (event) => {
              event.preventDefault()
              void next()
            }
          : submit
      }
      onMouseDown={keepFieldFocus}
      noValidate
      aria-label={ariaLabel}
      aria-describedby={formError ? `${id}-form` : undefined}
      className={cn("flex flex-col gap-8", !part && "max-w-2xl")}
    >
      {formError && (
        <FormAlert tone="destructive" id={`${id}-form`} ref={formErrorRef}>
          {formError}
        </FormAlert>
      )}

      {showType && (
        <fieldset className="flex flex-col gap-3" aria-describedby={errors.provider_type ? `${id}-type-error` : undefined}>
          <legend className="mb-3 text-h3 font-semibold">Tipe usaha</legend>
          <Controller
            control={control}
            name="provider_type"
            render={({ field }) => (
              <ChoiceList>
                {(["INDIVIDUAL", "BUSINESS"] as const).map((value, index) => (
                  <ChoiceRow
                    key={value}
                    type="radio"
                    name={field.name}
                    value={value}
                    checked={field.value === value}
                    onChange={(checked) => checked && field.onChange(value)}
                    title={PROVIDER_TYPE_OWNER_LABEL[value]}
                    description={TYPE_DESCRIPTION[value]}
                    inputRef={index === 0 ? field.ref : undefined}
                  />
                ))}
              </ChoiceList>
            )}
          />
          <FieldError id={`${id}-type-error`} message={errors.provider_type?.message} />
        </fieldset>
      )}

      {showProfile && (
        <>
          <fieldset className="flex flex-col gap-5">
            <legend className="mb-5 text-h3 font-semibold">Tentang usaha</legend>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-name`} className="text-sm font-medium">
                {nameOptional ? "Nama usaha (opsional)" : "Nama usaha"}
              </label>
              <Input
                id={`${id}-name`}
                autoComplete="organization"
                aria-invalid={errors.business_name ? true : undefined}
                aria-describedby={describedBy(nameOptional && `${id}-name-hint`, errors.business_name && `${id}-name-error`)}
                {...register("business_name")}
              />
              {nameOptional && <FieldHint id={`${id}-name-hint`}>Kalau dikosongkan, namamu yang tampil di halaman penyedia.</FieldHint>}
              <FieldError id={`${id}-name-error`} message={errors.business_name?.message} />
            </div>
    
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-bio`} className="text-sm font-medium">
                Deskripsi (opsional)
              </label>
              <Textarea
                id={`${id}-bio`}
                rows={4}
                aria-invalid={errors.bio ? true : undefined}
                aria-describedby={describedBy(`${id}-bio-hint`, errors.bio && `${id}-bio-error`)}
                {...register("bio")}
              />
              <div className="flex items-start justify-between gap-3">
                <FieldHint id={`${id}-bio-hint`}>Ceritakan jasa yang kamu kerjakan dan pengalamanmu. Tampil di halaman penyedia.</FieldHint>
                {bio.length >= BIO_COUNTER_FROM && (
                  <span className="shrink-0 text-sm text-muted-foreground tabular-nums" aria-live="polite">
                    {formatAngka(bio.length)}/{formatAngka(BIO_MAX)}
                  </span>
                )}
              </div>
              <FieldError id={`${id}-bio-error`} message={errors.bio?.message} />
            </div>
          </fieldset>
    
          <fieldset className="flex flex-col gap-5">
            <legend className="mb-5 text-h3 font-semibold">Area layanan</legend>
            {areaNote}
            <div role="group" aria-labelledby={`${id}-point`} className="flex flex-col gap-1.5">
              <p id={`${id}-point`} className="text-sm font-medium">
                Lokasi basis
              </p>
              <p className="text-sm text-muted-foreground">Titik tempat usahamu berangkat. Jarak ke pelanggan diukur dari sini.</p>
              <Controller
                control={control}
                name="point"
                render={({ field }) => (
                  <MapPicker
                    label="Peta lokasi basis usaha"
                    value={field.value}
                    onChange={field.onChange}
                    ref={field.ref}
                    invalid={Boolean(errors.point)}
                    errorId={errors.point && `${id}-point-error`}
                  />
                )}
              />
              <FieldError id={`${id}-point-error`} message={errors.point?.message} />
            </div>
    
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-radius`} className="text-sm font-medium">
                Radius layanan (km)
              </label>
              <Input
                id={`${id}-radius`}
                inputMode="decimal"
                autoComplete="off"
                className="max-w-40 tabular-nums"
                aria-invalid={errors.service_radius_km ? true : undefined}
                aria-describedby={describedBy(`${id}-radius-hint`, errors.service_radius_km && `${id}-radius-error`)}
                {...register("service_radius_km")}
              />
              <FieldHint id={`${id}-radius-hint`}>
                Pelanggan yang berada di luar radius ini dari lokasi basis tidak melihat jasamu di pencarian dan tidak bisa memesan.
              </FieldHint>
              <FieldError id={`${id}-radius-error`} message={errors.service_radius_km?.message} />
            </div>
    
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-address`} className="text-sm font-medium">
                Alamat basis (opsional)
              </label>
              <Textarea
                id={`${id}-address`}
                rows={2}
                autoComplete="street-address"
                aria-invalid={errors.base_address ? true : undefined}
                aria-describedby={describedBy(`${id}-address-hint`, errors.base_address && `${id}-address-error`)}
                {...register("base_address")}
              />
              {/* Profil publik tidak memuat alamat dan koordinat basis (D78). */}
              <FieldHint id={`${id}-address-hint`}>Untuk pemeriksaan admin, tidak tampil ke pelanggan.</FieldHint>
              <FieldError id={`${id}-address-error`} message={errors.base_address?.message} />
            </div>
          </fieldset>
        </>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        {part === "type" ? (
          // key sendiri: tanpa itu React memakai ulang tombol ini sebagai tombol kirim langkah profil, dan klik Lanjut
          // ikut mengirim formulir (pelajaran W7b).
          <Button key="lanjut" type="button" size="lg" onClick={() => void next()}>
            Lanjut
          </Button>
        ) : submitOnlyWhenDirty && !isDirty && !isSubmitting ? (
          <p className="text-sm text-muted-foreground">Ubah isian di atas untuk menyimpan perubahan.</p>
        ) : (
          <Button key="kirim" type="submit" size="lg" loading={isSubmitting}>
            {isSubmitting ? pendingLabel : submitLabel}
          </Button>
        )}
        {part === "profile" && onBack && (
          <Button type="button" size="lg" variant="outline" disabled={isSubmitting} onClick={onBack}>
            Kembali
          </Button>
        )}
        {onCancel && (
          <Button type="button" size="lg" variant="ghost" disabled={isSubmitting} onClick={onCancel}>
            Batal
          </Button>
        )}
      </div>
    </form>
  )
}
