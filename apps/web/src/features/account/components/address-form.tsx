"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useEffect, useId, useRef, useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { MapPicker } from "@/components/shared/map-picker"
import { Button } from "@/components/ui/button"
import { DialogBody, DialogFooter } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { describedBy, FieldError, FieldHint } from "@/features/auth/components/field-error"
import { FormAlert } from "@/features/auth/components/form-alert"
import { TextField } from "@/features/auth/components/text-field"
import { keepFieldFocus } from "@/features/auth/keep-field-focus"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-error"
import type { AddressDto } from "@/types/api/address"
import { createAddress, updateAddress } from "../api"
import { applyFormError } from "../form-error"
import {
  addressFormSchema,
  mapAddressError,
  toAddressFormValues,
  toAddressInput,
  type AddressFormValues,
} from "../schemas"
import { RegionFields, type PendingRegion } from "./region-fields"

/**
 * Isi modal alamat (usulan D438, menggantikan halaman D429): bagian tengah digulir, tombol di kaki dialog yang
 * selalu terlihat. Hanya dipakai di dalam AddressDialog.
 */
export function AddressForm({
  address,
  onSaved,
  onGone,
  onCancel,
}: {
  /** null untuk alamat baru. */
  address: AddressDto | null
  onSaved: (saved: AddressDto) => Promise<void>
  /** Alamat yang diubah sudah dihapus, misalnya dari perangkat lain. */
  onGone: () => void
  onCancel: () => void
}) {
  const [formError, setFormError] = useState<string | null>(null)
  const id = useId()
  const formErrorRef = useRef<HTMLDivElement>(null)
  const pendingRegion = useRef<PendingRegion | null>(null)

  const form = useForm<AddressFormValues>({
    resolver: zodResolver(addressFormSchema),
    mode: "onTouched",
    defaultValues: toAddressFormValues(address),
  })
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = form

  useEffect(() => {
    if (formError) formErrorRef.current?.focus()
  }, [formError])

  const save = handleSubmit(async (values) => {
    if (!values.point) return
    setFormError(null)
    const input = toAddressInput(values, values.point)
    let saved: AddressDto
    try {
      saved = address ? await updateAddress(address.id, input) : await createAddress(input)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) onGone()
      else setFormError(applyFormError(error, mapAddressError, setError))
      return
    }
    await onSaved(saved)
  })

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    // Portal Dialog tetap meneruskan event React ke leluhurnya: dari formulir pesan, submit ini akan ikut
    // mengirim <form> pesan kalau tidak dihentikan di sini.
    event.stopPropagation()
    // Ketikan wilayah yang belum dipilih: diambil kalau cocok, selain itu ditolak supaya tidak hilang diam-diam.
    const pending = pendingRegion.current
    if (pending && !pending.settle()) {
      event.preventDefault()
      setError(pending.level, { message: "Pilih dari daftar, atau kosongkan." }, { shouldFocus: true })
      return
    }
    void save(event)
  }

  return (
    <form
      onSubmit={onSubmit}
      onMouseDown={keepFieldFocus}
      noValidate
      aria-label={address ? "Ubah alamat" : "Tambah alamat"}
      aria-describedby={formError ? `${id}-form` : undefined}
      className="flex min-h-0 flex-1 flex-col"
    >
      <DialogBody className="flex flex-col gap-5">
        {formError && (
          <FormAlert tone="destructive" id={`${id}-form`} ref={formErrorRef}>
            {formError}
          </FormAlert>
        )}

        <TextField
          label="Nama alamat (opsional)"
          placeholder="Rumah…"
          error={errors.label?.message}
          field={register("label")}
          autoComplete="off"
        />

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-line`} className="text-sm font-medium">
            Alamat lengkap
          </label>
          <Textarea
            id={`${id}-line`}
            rows={3}
            autoComplete="street-address"
            placeholder="Jl. Tukad Badung No. 10, Renon…"
            aria-invalid={errors.address_line ? true : undefined}
            aria-describedby={describedBy(`${id}-line-hint`, errors.address_line && `${id}-line-error`)}
            {...register("address_line")}
          />
          {/* Snapshot pesanan hanya menyalin teks ini (orders.service serviceLocation). */}
          <FieldHint id={`${id}-line-hint`}>
            Tulis jalan, nomor, dan daerahnya. Teks ini yang dilihat pekerja.
          </FieldHint>
          <FieldError id={`${id}-line-error`} message={errors.address_line?.message} />
        </div>

        <div role="group" aria-labelledby={`${id}-point`} className="flex flex-col gap-1.5">
          <p id={`${id}-point`} className="text-sm font-medium">
            Titik lokasi
          </p>
          <Controller
            control={control}
            name="point"
            render={({ field }) => (
              <MapPicker
                label="Peta titik lokasi alamat"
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

        <div className="grid gap-5 sm:grid-cols-2">
          <RegionFields
            form={form}
            onPending={(pending) => {
              pendingRegion.current = pending
            }}
          />
          <TextField
            label="Kode pos (opsional)"
            error={errors.postal_code?.message}
            field={register("postal_code")}
            placeholder="80226"
            inputMode="numeric"
            autoComplete="postal-code"
          />
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={isSubmitting} onClick={onCancel}>
          Batal
        </Button>
        <Button icon={ACTION_ICON.simpan} type="submit" loading={isSubmitting}>
          {isSubmitting ? "Menyimpan…" : "Simpan alamat"}
        </Button>
      </DialogFooter>
    </form>
  )
}
