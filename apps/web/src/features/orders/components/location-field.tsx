"use client"

import { useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useId } from "react"
import { useWatch, type UseFormReturn } from "react-hook-form"
import { MapPicker } from "@/components/shared/map-picker"
import { LINK_CLASS } from "@/components/shared/link-class"
import { Textarea } from "@/components/ui/textarea"
import { newAddressHref } from "@/features/account/address-return"
import { describedBy, FieldError, FieldHint } from "@/features/auth/components/field-error"
import type { AddressDto } from "@/types/api/address"
import { saveOrderDraft } from "../order-draft"
import { OTHER_LOCATION, type OrderFormValues } from "../order-form"
import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"
import { ERROR_FOCUS_ATTR } from "./option-picker"

/**
 * Lokasi layanan (PRD 5.3 langkah 3): alamat tersimpan, atau "Lokasi lain" lewat MapPicker yang
 * sudah memuat tombol "Pakai lokasiku". Sumber lokasi diturunkan saat kirim (toCreateOrderBody).
 */
export function LocationField({
  form,
  addresses,
  listingId,
}: {
  form: UseFormReturn<OrderFormValues>
  addresses: AddressDto[]
  listingId: string
}) {
  const queryClient = useQueryClient()
  const id = useId()
  const { control, setValue, register, formState } = form
  const addressId = useWatch({ control, name: "address_id" })
  const point = useWatch({ control, name: "point" })
  const errors = formState.errors
  const touched = formState.isSubmitted
  const other = addressId === OTHER_LOCATION
  const pointError = errors.point?.message
  const addressError = errors.service_address?.message
  const choiceError = errors.address_id?.message

  return (
    <div className="flex flex-col gap-4">
      {addresses.length > 0 ? (
        <ChoiceList>
          {addresses.map((a, i) => (
            <ChoiceRow
              key={a.id}
              type="radio"
              name="address_id"
              value={a.id}
              checked={addressId === a.id}
              onChange={() => setValue("address_id", a.id, { shouldValidate: touched })}
              title={a.label ?? (a.is_default ? "Alamat utama" : "Alamat")}
              description={a.address_line}
              describedBy={choiceError ? `${id}-choice` : undefined}
              focusMark={choiceError && i === 0 ? { [ERROR_FOCUS_ATTR]: "" } : undefined}
            />
          ))}
          <ChoiceRow
            type="radio"
            name="address_id"
            value={OTHER_LOCATION}
            checked={other}
            onChange={() => setValue("address_id", OTHER_LOCATION, { shouldValidate: touched })}
            title="Lokasi lain"
            description="Pakai lokasimu sekarang atau pilih titik di peta"
          />
        </ChoiceList>
      ) : (
        <p className="text-sm text-muted-foreground">
          Belum ada alamat tersimpan.{" "}
          {/* Isian formulir dititipkan, lalu dipulihkan saat kembali (usulan D429). */}
          <Link
            href={newAddressHref(listingId)}
            onClick={() => saveOrderDraft(queryClient, listingId, form.getValues())}
            className={LINK_CLASS}
          >
            Simpan alamat dulu
          </Link>{" "}
          supaya pesanan berikutnya lebih cepat. Isianmu di halaman ini tidak hilang.
        </p>
      )}
      <FieldError id={`${id}-choice`} message={choiceError} />

      {other && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <MapPicker
              label="Titik lokasi layanan"
              value={point}
              invalid={pointError !== undefined}
              errorId={pointError ? `${id}-point` : undefined}
              onChange={(next) => setValue("point", next, { shouldValidate: touched })}
              onLocate={(gpsPoint, accuracy) => setValue("gps", { point: gpsPoint, accuracy })}
              // Tombol "Pakai lokasiku" jadi tujuan fokus galat; galatnya terbaca lewat aria-describedby.
              ref={(button) => {
                button?.toggleAttribute(ERROR_FOCUS_ATTR, pointError !== undefined)
              }}
            />
            <FieldError id={`${id}-point`} message={pointError} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-address`} className="text-sm font-medium">
              Alamat lengkap
            </label>
            <Textarea
              id={`${id}-address`}
              rows={3}
              autoComplete="street-address"
              placeholder="Contoh: Jl. Tukad Badung No. 10, Renon, Denpasar…"
              aria-invalid={addressError ? true : undefined}
              aria-describedby={describedBy(`${id}-address-hint`, addressError && `${id}-address-error`)}
              {...(addressError ? { [ERROR_FOCUS_ATTR]: "" } : {})}
              {...register("service_address")}
            />
            {/* H150: teks inilah yang dibaca pekerja, jadi patokan ditulis di sini atau di Catatan. */}
            <FieldHint id={`${id}-address-hint`}>Teks ini yang dilihat pekerja. Sertakan nomor rumah dan patokan.</FieldHint>
            <FieldError id={`${id}-address-error`} message={addressError} />
          </div>
        </div>
      )}
    </div>
  )
}
