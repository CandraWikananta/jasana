"use client"

import { useId, useState } from "react"
import { useWatch, type UseFormReturn } from "react-hook-form"
import { MapPicker } from "@/components/shared/map-picker"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { AddressDialog } from "@/features/account/components/address-dialog"
import { describedBy, FieldError, FieldHint } from "@/features/auth/components/field-error"
import { ACTION_ICON } from "@/lib/action-icons"
import type { AddressDto } from "@/types/api/address"
import { OTHER_LOCATION, type OrderFormValues } from "../order-form"
import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"
import { ERROR_FOCUS_ATTR } from "./option-picker"

/**
 * Lokasi layanan (PRD 5.3 langkah 3): alamat tersimpan, atau "Lokasi lain" lewat MapPicker yang
 * sudah memuat tombol "Pakai lokasiku". Sumber lokasi diturunkan saat kirim (toCreateOrderBody).
 * Tambah alamat membuka modal yang sama dengan /akun/alamat (usulan D438): pengguna tidak meninggalkan halaman,
 * jadi isian pesan tetap utuh, dan alamat baru langsung terpilih setelah tersimpan.
 */
export function LocationField({
  form,
  addresses,
}: {
  form: UseFormReturn<OrderFormValues>
  addresses: AddressDto[]
}) {
  const id = useId()
  const [adding, setAdding] = useState(false)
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
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">
            Belum ada alamat tersimpan. Simpan alamat supaya pesanan berikutnya lebih cepat, atau tentukan lokasinya di peta
            di bawah.
          </p>
          <Button type="button" variant="outline" icon={ACTION_ICON.tambah} onClick={() => setAdding(true)}>
            Tambah alamat
          </Button>
        </div>
      )}
      <AddressDialog
        open={adding}
        onOpenChange={setAdding}
        address={null}
        onSaved={(saved) => setValue("address_id", saved.id, { shouldValidate: touched })}
      />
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
