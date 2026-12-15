"use client"

import type { BookingMode } from "@jasana/shared"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, PackageX, Store } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { Controller, useForm, useWatch, type Resolver } from "react-hook-form"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { EscrowNote } from "@/components/shared/escrow-note"
import { ModeBadge } from "@/components/shared/mode-badge"
import { MoneyText } from "@/components/shared/money-text"
import { NotFoundView } from "@/components/shared/not-found-view"
import { PriceBreakdown } from "@/components/shared/price-breakdown"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useAddresses } from "@/features/account/queries"
import { describedBy, FieldError, FieldHint } from "@/features/auth/components/field-error"
import { FormAlert } from "@/features/auth/components/form-alert"
import { keepFieldFocus } from "@/features/auth/keep-field-focus"
import { useMe } from "@/features/auth/queries"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError, isNotFound } from "@/lib/api-client"
import { getErrorMessage, UNKNOWN_ERROR_MESSAGE } from "@/lib/error-messages"
import { formatDurasi } from "@/lib/format"
import { qk } from "@/lib/query-keys"
import { formatTanggalJam, pilihanJam, pilihanTanggal, tanggalWita, witaToIso } from "@/lib/time"
import type { AddressDto } from "@/types/api/address"
import type { ListingDetail } from "@/types/api/listing"
import { createOrder } from "../api"
import { takeOrderDraft } from "../order-draft"
import {
  estimateDuration,
  estimateOrderPrice,
  initialSelection,
  mapCreateOrderError,
  NOTES_MAX,
  orderableOptions,
  orderFormSchema,
  OTHER_LOCATION,
  toCreateOrderBody,
  type OfferedOption,
  type OptionValue,
  type OrderFormField,
  type OrderFormValues,
} from "../order-form"
import { useListingForOrder, useSubcategoryAttributes } from "../queries"
import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"
import { LocationField } from "./location-field"
import { ERROR_FOCUS_ATTR, OptionPicker } from "./option-picker"
import { isOwnListing } from "./pesan-button"
import { VerifyEmailFirst } from "./verify-email-first"

/** /pesan/[listingId] (PRD Frontend 5.3). AreaGate di layout sudah memastikan sesi dan /auth/me. */
export function OrderFormPage({ listingId }: { listingId: string }) {
  const { data: me } = useMe()
  const listing = useListingForOrder(listingId)
  const attributes = useSubcategoryAttributes(listing.data?.subcategory.id)
  const addresses = useAddresses()
  // 403 EMAIL_NOT_VERIFIED dari server walaupun /auth/me masih bilang terverifikasi.
  const [emailBlocked, setEmailBlocked] = useState(false)

  if (!me) return null
  if (!me.email_verified || emailBlocked) {
    return <VerifyEmailFirst email={me.email} withResend={me.email_verified} backHref={`/listing/${listingId}`} />
  }
  if (listing.error) {
    return isNotFound(listing.error) ? (
      <NotFoundView title="Jasa tidak ditemukan" description="Jasa ini sudah tidak tayang atau alamatnya salah." href="/cari" actionLabel="Cari jasa lain" />
    ) : (
      <ErrorState message={errorText(listing.error)} onRetry={() => void listing.refetch()} />
    )
  }
  const loadError = attributes.error ?? addresses.error
  if (loadError) {
    return (
      <ErrorState
        message={errorText(loadError)}
        onRetry={() => void Promise.all([attributes.error && attributes.refetch(), addresses.error && addresses.refetch()])}
      />
    )
  }
  if (!listing.data || !attributes.data || !addresses.data) return <OrderFormSkeleton />

  const data = listing.data
  if (isOwnListing(me, data.provider.id)) {
    return (
      <EmptyState
        icon={Store}
        titleAs="h1"
        className="py-16"
        title="Ini jasa usahamu sendiri"
        description="Jasa milik usaha tempat kamu terdaftar tidak bisa dipesan dari akun ini."
        action={<BackToListing id={data.id} />}
      />
    )
  }
  const { options, blocked } = orderableOptions(attributes.data, data.option_prices)
  if (blocked || (!data.supports_scheduled && !data.supports_available_now)) {
    return (
      <EmptyState
        icon={PackageX}
        titleAs="h1"
        className="py-16"
        title="Jasa ini belum bisa dipesan"
        description="Penyedia belum melengkapi pilihan yang wajib untuk jasa ini."
        action={<BackToListing id={data.id} />}
      />
    )
  }
  return (
    <ResetOnLeave>
      <OrderForm
        listing={data}
        options={options}
        addresses={addresses.data}
        onEmailBlocked={() => {
          setEmailBlocked(true)
          // Formulir diganti tampilan verifikasi; fokus ke konten supaya tidak jatuh ke body.
          requestAnimationFrame(() => document.getElementById("konten")?.focus())
        }}
      />
    </ResetOnLeave>
  )
}

function errorText(error: unknown): string {
  return error instanceof ApiError ? getErrorMessage(error.code) : UNKNOWN_ERROR_MESSAGE
}

function BackToListing({ id }: { id: string }) {
  return (
    <Button asChild variant="outline">
      <Link href={`/listing/${id}`}>Kembali ke jasa</Link>
    </Button>
  )
}

/** Alamat utama, lalu yang pertama, lalu "Lokasi lain" kalau belum ada alamat. */
const defaultAddressId = (addresses: AddressDto[]) =>
  addresses.find((a) => a.is_default)?.id ?? addresses[0]?.id ?? OTHER_LOCATION

/** Jangkauan pilihan tanggal (usulan D392). Batas tampilan saja; server tidak membatasi jadwal maksimum. */
const SCHEDULE_DAYS = 30

const MODE_HINT: Record<BookingMode, string> = {
  SCHEDULED: "Pilih tanggal dan jam kunjungan",
  // Bersyarat seperti detail jasa: API detail tidak tahu ada pekerja yang sedang siap (usulan D277).
  AVAILABLE_NOW: "Datang secepatnya, kalau ada pekerja yang sedang siap",
}

function OrderForm({
  listing,
  options,
  addresses,
  onEmailBlocked,
}: {
  listing: ListingDetail
  options: OfferedOption[]
  addresses: AddressDto[]
  onEmailBlocked: () => void
}) {
  const id = useId()
  const router = useRouter()
  const queryClient = useQueryClient()
  const formRef = useRef<HTMLFormElement>(null)
  const alertRef = useRef<HTMLDivElement>(null)
  const [formError, setFormError] = useState<string | null>(null)
  // Pilihan tanggal dan jam sekali per kunjungan halaman (ResetOnLeave memasang ulang). Usulan D392 (H165):
  // Select berbahasa Indonesia, 30 hari ke depan dan jam per 15 menit format 24 jam. Jam yang sudah lewat
  // hari ini dinonaktifkan; penentu akhirnya tetap validasi schedulePast dan server.
  const [schedule] = useState(() => {
    const now = Date.now()
    const today = tanggalWita(new Date(now))
    return { now, today, dates: pilihanTanggal(today, SCHEDULE_DAYS), times: pilihanJam(15) }
  })
  const modes: BookingMode[] = [
    ...(listing.supports_scheduled ? (["SCHEDULED"] as const) : []),
    ...(listing.supports_available_now ? (["AVAILABLE_NOW"] as const) : []),
  ]

  const schema = useMemo(() => orderFormSchema(options), [options])
  const form = useForm<OrderFormValues>({
    // Record pilihan dari skema bertipe unknown; bentuk pastinya dijaga OptionPicker.
    resolver: zodResolver(schema) as unknown as Resolver<OrderFormValues>,
    mode: "onTouched",
    shouldFocusError: false,
    defaultValues: {
      booking_mode: modes[0],
      date: "",
      time: "",
      address_id: defaultAddressId(addresses),
      service_address: "",
      point: null,
      gps: null,
      service_notes: "",
      selected_options: initialSelection(options),
    },
  })
  const { register, reset, setValue, setError, clearErrors, handleSubmit, formState, control } = form

  // Kembali dari "Simpan alamat dulu" (usulan D429). Di efek, bukan nilai awal: ResetOnLeave sudah memasang formulir
  // ini saat halamannya masih tersembunyi, sebelum alamat baru ada. Alamatnya dibaca dari cache dengan alasan sama.
  useEffect(() => {
    const draft = takeOrderDraft(queryClient, listing.id)
    if (!draft) return
    const saved = queryClient.getQueryData<AddressDto[]>(qk.addresses) ?? []
    reset({ ...draft, address_id: defaultAddressId(saved) }, { keepDefaultValues: true })
  }, [queryClient, listing.id, reset])

  const values = useWatch({ control }) as OrderFormValues
  const optionErrors = Object.fromEntries(
    Object.entries((formState.errors.selected_options ?? {}) as Record<string, { message?: string } | undefined>).map(([k, v]) => [k, v?.message]),
  )

  const estimate = estimateOrderPrice(listing.price, options, values.selected_options)
  const duration = estimateDuration(listing.estimated_duration_minutes, options, values.selected_options)

  const create = useMutation({
    mutationFn: createOrder,
    onSuccess: (order) => {
      // Angka final dari respons server (aturan web 2); halaman pesanan langsung punya datanya.
      queryClient.setQueryData(qk.orders.detail(order.id), order)
      void queryClient.invalidateQueries({ queryKey: qk.orders.lists })
      router.replace(`/pesanan/${order.id}`)
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) return showErrors({ fields: {}, form: UNKNOWN_ERROR_MESSAGE })
      if (error.code === "EMAIL_NOT_VERIFIED") {
        void queryClient.invalidateQueries({ queryKey: qk.me })
        return onEmailBlocked()
      }
      // 403 lain dan 409 berarti keadaan sudah berubah (PRD 7.2): muat ulang data terkait.
      if (error.code === "FORBIDDEN_ACTOR") void queryClient.invalidateQueries({ queryKey: qk.me })
      if (error.status === 409 || error.status === 404) void queryClient.invalidateQueries({ queryKey: qk.listings.detail(listing.id) })
      if (error.status === 404) void queryClient.invalidateQueries({ queryKey: qk.addresses })
      showErrors(mapCreateOrderError(error, values.booking_mode))
    },
  })

  function focusFirstError() {
    requestAnimationFrame(() => {
      // Penanda pertama yang bisa difokus: tombol Kurangi di batas bawah sedang nonaktif.
      const marked = [...(formRef.current?.querySelectorAll<HTMLElement>(`[${ERROR_FOCUS_ATTR}]`) ?? [])]
      const target = marked.find((el) => !el.matches(":disabled")) ?? alertRef.current
      target?.focus()
    })
  }

  function showErrors(view: { fields: Partial<Record<OrderFormField, string>>; form: string | null }) {
    flushSync(() => {
      for (const [field, message] of Object.entries(view.fields)) setError(field as OrderFormField, { message })
      setFormError(view.form)
    })
    focusFirstError()
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    void handleSubmit(
      (valid) => {
        setFormError(null)
        create.mutate(toCreateOrderBody(listing.id, valid))
      },
      () => focusFirstError(),
    )(event)
  }

  const scheduleIso = witaToIso(values.date, values.time)
  const selectedAddress = addresses.find((a) => a.id === values.address_id)
  const timeError = formState.errors.time?.message
  const notesError = formState.errors.service_notes?.message
  const submitting = create.isPending || create.isSuccess
  const sections = ["Mode dan waktu", "Lokasi", ...(options.length > 0 ? ["Pilihan"] : []), "Catatan", "Ringkasan"]
  const n = (title: string) => sections.indexOf(title) + 1

  const submitButton = (className: string) => (
    <Button icon={ACTION_ICON.kirim} type="submit" size="lg" loading={submitting} className={className}>
      {submitting ? "Mengirim…" : "Kirim pesanan"}
    </Button>
  )

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} onMouseDown={keepFieldFocus} className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <Button asChild variant="ghost" className="-ml-3 self-start">
          <Link href={`/listing/${listing.id}`}>
            <ArrowLeft aria-hidden />
            Kembali ke jasa
          </Link>
        </Button>
        <div className="flex flex-col gap-1">
          <h1 className="text-h1 font-bold text-balance break-words">Pesan {listing.title}</h1>
          <p className="text-sm text-muted-foreground">{listing.provider.display_name}</p>
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-5 lg:items-start">
        <div className="flex min-w-0 flex-col gap-8 lg:col-span-3">
          <FormSection number={n("Mode dan waktu")} title="Mode dan waktu">
            {modes.length > 1 ? (
              <ChoiceList>
                {modes.map((mode) => (
                  <ChoiceRow
                    key={mode}
                    type="radio"
                    name="booking_mode"
                    value={mode}
                    checked={values.booking_mode === mode}
                    onChange={() => {
                      setValue("booking_mode", mode)
                      if (mode === "AVAILABLE_NOW") clearErrors("time")
                    }}
                    title={<ModeBadge mode={mode} />}
                    description={MODE_HINT[mode]}
                  />
                ))}
              </ChoiceList>
            ) : (
              <div className="flex items-center gap-3">
                <ModeBadge mode={modes[0]} />
                <span className="text-sm text-muted-foreground">{MODE_HINT[modes[0]]}</span>
              </div>
            )}
            {values.booking_mode === "SCHEDULED" && (
              <div className="flex flex-col gap-1.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Controller
                    control={control}
                    name="date"
                    render={({ field }) => (
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <label htmlFor={`${id}-date`} className="text-sm font-medium">
                          Tanggal
                        </label>
                        <Select
                          name={field.name}
                          value={field.value}
                          onValueChange={(value) => {
                            field.onChange(value)
                            if (formState.isSubmitted) void form.trigger("time")
                          }}
                        >
                          <SelectTrigger
                            id={`${id}-date`}
                            ref={field.ref}
                            onBlur={field.onBlur}
                            className="w-full"
                            aria-invalid={timeError ? true : undefined}
                            aria-describedby={describedBy(`${id}-time-hint`, timeError && `${id}-time-error`)}
                            {...(timeError ? { [ERROR_FOCUS_ATTR]: "" } : {})}
                          >
                            <SelectValue placeholder="Pilih tanggal…" />
                          </SelectTrigger>
                          <SelectContent>
                            {schedule.dates.map((d) => (
                              <SelectItem key={d.value} value={d.value}>
                                {d.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  />
                  <Controller
                    control={control}
                    name="time"
                    render={({ field }) => (
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <label htmlFor={`${id}-time`} className="text-sm font-medium">
                          Jam
                        </label>
                        <Select name={field.name} value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger
                            id={`${id}-time`}
                            ref={field.ref}
                            onBlur={field.onBlur}
                            className="w-full tabular-nums"
                            aria-invalid={timeError ? true : undefined}
                            aria-describedby={describedBy(`${id}-time-hint`, timeError && `${id}-time-error`)}
                          >
                            <SelectValue placeholder="Pilih jam…" />
                          </SelectTrigger>
                          <SelectContent>
                            {schedule.times.map((t) => (
                              <SelectItem
                                key={t.value}
                                value={t.value}
                                className="tabular-nums"
                                disabled={values.date === schedule.today && (witaToIso(schedule.today, t.value) ?? "") <= new Date(schedule.now).toISOString()}
                              >
                                {t.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  />
                </div>
                <FieldHint id={`${id}-time-hint`}>Tanggal dan jam dalam WITA.</FieldHint>
                <FieldError id={`${id}-time-error`} message={timeError} />
              </div>
            )}
          </FormSection>

          <FormSection number={n("Lokasi")} title="Lokasi">
            <LocationField form={form} addresses={addresses} listingId={listing.id} />
          </FormSection>

          {options.length > 0 && (
            <FormSection number={n("Pilihan")} title="Pilihan">
              <OptionPicker
                options={options}
                value={values.selected_options}
                errors={optionErrors}
                onChange={(key, next: OptionValue) =>
                  setValue(`selected_options.${key}`, next, { shouldValidate: formState.isSubmitted })
                }
              />
            </FormSection>
          )}

          <FormSection number={n("Catatan")} title="Catatan">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-notes`} className="text-sm font-medium">
                Catatan untuk pekerja <span className="font-normal text-muted-foreground">(opsional)</span>
              </label>
              <Textarea
                id={`${id}-notes`}
                rows={3}
                autoComplete="off"
                maxLength={NOTES_MAX}
                placeholder="Contoh: pagar hijau, rumah kedua dari ujung…"
                aria-invalid={notesError ? true : undefined}
                aria-describedby={describedBy(notesError && `${id}-notes-error`)}
                {...(notesError ? { [ERROR_FOCUS_ATTR]: "" } : {})}
                {...register("service_notes")}
              />
              <FieldError id={`${id}-notes-error`} message={notesError} />
            </div>
          </FormSection>
        </div>

        {/* HP: bagian terakhir di alur. lg: menempel di kanan bersama tombolnya (PRD 5.3). */}
        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:col-span-2 lg:rounded-lg lg:border lg:border-border lg:bg-card lg:p-5">
          <SectionTitle number={n("Ringkasan")} title="Ringkasan" />
          <dl className="flex flex-col gap-3 text-sm">
            <SummaryRow label="Jadwal">
              {values.booking_mode === "AVAILABLE_NOW"
                ? "Sekarang, secepatnya"
                : scheduleIso
                  ? formatTanggalJam(scheduleIso)
                  : <span className="text-muted-foreground">Belum dipilih</span>}
            </SummaryRow>
            <SummaryRow label="Lokasi">
              {selectedAddress?.address_line ?? (values.service_address.trim() || <span className="text-muted-foreground">Belum ditentukan</span>)}
            </SummaryRow>
            {duration !== null && <SummaryRow label="Lama pengerjaan">Perkiraan {formatDurasi(duration)}</SummaryRow>}
          </dl>
          <PriceBreakdown price={estimate} estimate className="border-t border-border pt-4" />
          <div className="flex flex-col gap-2">
            <p className="text-sm text-pretty">Kamu baru membayar setelah penyedia menerima pesanan.</p>
            <EscrowNote />
          </div>
          {formError && (
            <FormAlert ref={alertRef} tone="destructive">
              {formError}
            </FormAlert>
          )}
          {submitButton("hidden w-full lg:inline-flex")}
        </aside>
      </div>

      {/* pb-safe px-safe (D256): elemen fixed tidak ikut padding body. Satu tombol primary per lebar layar. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card px-safe pb-safe shadow-sm lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-6">
          <p className="flex flex-col">
            <span className="text-sm text-muted-foreground">Perkiraan total</span>
            <MoneyText amount={estimate.total_amount} className="text-h3 font-bold" />
          </p>
          {submitButton("min-w-36")}
        </div>
      </div>
    </form>
  )
}

function SectionTitle({ number, title }: { number: number; title: string }) {
  return (
    <h2 className="flex items-center gap-3 text-h3 font-semibold">
      <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-sm tabular-nums">
        {number}
      </span>
      {title}
    </h2>
  )
}

function FormSection({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle number={number} title={title} />
      {children}
    </section>
  )
}

function SummaryRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium break-words">{children}</dd>
    </div>
  )
}

/** Sebentuk formulir: judul, tiga bagian, dan panel ringkasan di kanan mulai lg. */
function OrderFormSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Memuat formulir pesan">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-11 w-36" />
        <Skeleton className="h-9 w-3/4" />
        <Skeleton className="h-5 w-40" />
      </div>
      <div className="grid gap-8 lg:grid-cols-5">
        <div className="flex flex-col gap-8 lg:col-span-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex flex-col gap-4">
              <Skeleton className="h-7 w-44" />
              <Skeleton className="h-28 w-full rounded-lg" />
            </div>
          ))}
        </div>
        <Skeleton className="hidden h-96 rounded-lg lg:col-span-2 lg:block" />
      </div>
    </div>
  )
}
