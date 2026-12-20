"use client"

import { useId } from "react"
import { Controller, useWatch, type UseFormReturn } from "react-hook-form"
import { Button } from "@/components/ui/button"
import { Combobox, type SettlePending } from "@/components/ui/combobox"
import { describedBy, FieldError, FieldHint } from "@/features/auth/components/field-error"
import { ACTION_ICON } from "@/lib/action-icons"
import { useProvinceRegions } from "../queries"
import { filterRegions, findRegion, PROVINCE_NAMES, provinceCode, type RegionLevel } from "../regions"
import type { AddressFormValues } from "../schemas"

/** Isian wilayah yang ketikannya belum dipilih, untuk diselesaikan formulir sebelum mengirim. */
export interface PendingRegion {
  level: RegionLevel
  settle: SettlePending
}

const NOT_LISTED = "Tidak ada di daftar. Biarkan, atau pilih yang sesuai."

/**
 * Provinsi, kota atau kabupaten, dan kecamatan berjenjang (usulan D427). Alamat lama yang diketik bebas tampil apa
 * adanya dan tidak diubah sampai pengguna memilih yang baru; kalau masih dikenali ("Denpasar" = Kota Denpasar),
 * daftar di bawahnya langsung bisa dipakai.
 */
export function RegionFields({
  form,
  onPending,
}: {
  form: UseFormReturn<AddressFormValues>
  onPending: (pending: PendingRegion | null) => void
}) {
  const { control, setValue } = form
  const [provinceText, cityText] = useWatch({ control, name: ["province", "city"] })
  const province = findRegion(PROVINCE_NAMES, provinceText, "province")
  const regions = useProvinceRegions(province && provinceCode(province))
  const cities = regions.data ? Object.keys(regions.data) : []
  const city = findRegion(cities, cityText, "city")
  const districts = (city && regions.data?.[city]) || []
  const waiting = province !== null && !regions.data

  const clear = (...levels: RegionLevel[]) => levels.forEach((level) => setValue(level, "", { shouldDirty: true }))

  return (
    <>
      <RegionField
        form={form}
        level="province"
        label="Provinsi (opsional)"
        placeholder="Pilih Provinsi"
        options={PROVINCE_NAMES}
        onPending={onPending}
        onPicked={() => clear("city", "district")}
      />
      <div className="flex min-w-0 flex-col gap-1.5">
        <RegionField
          form={form}
          level="city"
          label="Kota atau kabupaten (opsional)"
          placeholder={waiting && regions.isFetching ? "Memuat…" : "Pilih Kota atau Kabupaten"}
          options={cities}
          blocked={province === null ? "Pilih provinsi dulu." : waiting ? "" : null}
          onPending={onPending}
          onPicked={() => clear("district")}
        />
        {waiting && regions.isError && !regions.isFetching && (
          <div role="alert" className="flex flex-col items-start gap-2 text-sm text-muted-foreground">
            Daftar wilayah belum termuat. Alamatmu tetap bisa disimpan tanpa ini.
            <Button icon={ACTION_ICON.ulangi} type="button" variant="outline" onClick={() => void regions.refetch()}>
              Coba lagi
            </Button>
          </div>
        )}
      </div>
      <RegionField
        form={form}
        level="district"
        label="Kecamatan (opsional)"
        placeholder="Pilih Kecamatan"
        options={districts}
        blocked={city !== null ? null : waiting ? "" : "Pilih kota atau kabupaten dulu."}
        onPending={onPending}
      />
    </>
  )
}

function RegionField({
  form,
  level,
  label,
  placeholder,
  options,
  blocked = null,
  onPending,
  onPicked,
}: {
  form: UseFormReturn<AddressFormValues>
  level: RegionLevel
  label: string
  placeholder: string
  options: readonly string[]
  /** Alasan isian belum bisa dibuka ("" tanpa keterangan), atau null kalau bisa. */
  blocked?: string | null
  onPending: (pending: PendingRegion | null) => void
  /** Nilainya berganti: isian di bawahnya tidak berlaku lagi. */
  onPicked?: () => void
}) {
  const id = useId()
  return (
    <Controller
      control={form.control}
      name={level}
      render={({ field, fieldState }) => {
        const unlisted = blocked === null && field.value !== "" && findRegion(options, field.value, level) === null
        const hint = blocked || (unlisted ? NOT_LISTED : null)
        const error = fieldState.error?.message
        return (
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor={id} className="text-sm font-medium">
              {label}
            </label>
            <Combobox
              id={id}
              name={field.name}
              label={label.replace(" (opsional)", "")}
              value={field.value}
              onChange={(value) => {
                field.onChange(value)
                form.clearErrors(level)
                onPicked?.()
              }}
              onBlur={() => {
                field.onBlur()
                form.clearErrors(level)
              }}
              filter={(query) => filterRegions(options, query, level)}
              match={(text) => findRegion(options, text, level)}
              onPending={(settle) => onPending(settle && { level, settle })}
              inputRef={field.ref}
              disabled={blocked !== null}
              placeholder={placeholder}
              invalid={error !== undefined}
              describedBy={describedBy(hint && `${id}-hint`, error && `${id}-error`)}
            />
            {hint && <FieldHint id={`${id}-hint`}>{hint}</FieldHint>}
            <FieldError id={`${id}-error`} message={error} />
          </div>
        )
      }}
    />
  )
}
