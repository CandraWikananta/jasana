"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useId, useRef, useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { StatusBanner } from "@/components/shared/status-banner"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { applyFormError } from "@/features/account/form-error"
import { describedBy, FieldError, FieldHint } from "@/features/auth/components/field-error"
import { FormAlert } from "@/features/auth/components/form-alert"
import { TextField } from "@/features/auth/components/text-field"
import { useMe } from "@/features/auth/queries"
import { ACTION_ICON } from "@/lib/action-icons"
import { formatAngka } from "@/lib/format"
import { loginHref } from "@/lib/safe-next"
import { useSessionStatus } from "@/lib/use-session-status"
import type { Me } from "@/types/api/auth"
import type { PublicProvider } from "@/types/api/provider"
import { applyAsWorker } from "../api"
import { getApplyEligibility } from "../logic"
import { applyFormSchema, EXPERIENCE_MAX, mapApplyError, toApplicationInput, type ApplyFormValues } from "../schemas"
import { ListingChecklist } from "./listing-checklist"

/** Query yang membuka Sheet lamaran otomatis setelah masuk (usulan D baru W4c). */
export const APPLY_QUERY = "lamar"

const PANEL = "flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"

export const applyLoginHref = (providerId: string) => loginHref(`/penyedia/${providerId}?${APPLY_QUERY}=1`)

/**
 * Bentuk awal panel lamaran, dirender server dan dipakai sebagai fallback Suspense. Klien yang sesinya belum
 * diketahui merender hal yang sama, jadi tidak ada geseran saat hidrasi.
 */
export function WorkerApplyPanelFallback({ providerId }: { providerId: string }) {
  return (
    <div className={PANEL}>
      <p className="text-sm text-muted-foreground">Usaha ini sedang menerima pekerja baru.</p>
      <Button asChild variant="outline">
        <Link href={applyLoginHref(providerId)} prefetch={false}>
          <ACTION_ICON.lamar aria-hidden />
          Lamar jadi pekerja di sini
        </Link>
      </Button>
    </div>
  )
}

/** Panel "Lamar jadi pekerja di sini" (PRD Frontend 4.2, D33, D53). Formulirnya di Sheet (D263). */
export function WorkerApplyPanel({ provider }: { provider: PublicProvider }) {
  return (
    <ResetOnLeave>
      <ApplyPanel provider={provider} />
    </ResetOnLeave>
  )
}

function ApplyPanel({ provider }: { provider: PublicProvider }) {
  const status = useSessionStatus()
  const { data: me } = useMe()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const eligibility = getApplyEligibility(status, me, provider.id)
  const wantsAuto = params.get(APPLY_QUERY) === "1"
  // null = belum disentuh pengguna: Sheet terbuka sendiri kalau datang dari /masuk dengan ?lamar=1.
  const [open, setOpen] = useState<boolean | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const isOpen = eligibility === "eligible" && !submitted && (open ?? wantsAuto)

  function close() {
    setOpen(false)
    if (wantsAuto) {
      const query = new URLSearchParams(params)
      query.delete(APPLY_QUERY)
      const text = query.toString()
      router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false })
    }
  }

  if (submitted) {
    return (
      <StatusBanner tone="success" title="Lamaranmu terkirim">
        <p>{provider.display_name} akan meninjau lamaranmu. Hasilnya dikirim lewat email.</p>
      </StatusBanner>
    )
  }
  if (eligibility === "unknown" || eligibility === "guest") return <WorkerApplyPanelFallback providerId={provider.id} />
  if (eligibility === "member-here") {
    return (
      <div className={PANEL}>
        <p className="text-sm text-muted-foreground">Kamu sudah tergabung di usaha ini.</p>
      </div>
    )
  }
  if (eligibility === "member-elsewhere") {
    return (
      <div className={PANEL}>
        <p className="text-sm text-muted-foreground text-pretty">
          Usaha ini sedang menerima pekerja baru. Kamu masih tercatat aktif di usaha lain, jadi belum bisa melamar ke sini.
        </p>
      </div>
    )
  }
  if (provider.listings.length === 0) {
    // Lamaran wajib mencentang minimal satu jasa tayang (D52), jadi tanpa jasa tayang formulirnya tidak dibuka.
    return (
      <div className={PANEL}>
        <p className="text-sm text-muted-foreground text-pretty">
          Usaha ini sedang menerima pekerja baru, tapi belum punya jasa yang tayang. Lamaran bisa dikirim setelah ada jasa tayang.
        </p>
      </div>
    )
  }
  return (
    <>
      <div className={PANEL}>
        <p className="text-sm text-muted-foreground">Usaha ini sedang menerima pekerja baru.</p>
        <Button icon={ACTION_ICON.lamar} variant="outline" onClick={() => setOpen(true)}>
          Lamar jadi pekerja di sini
        </Button>
      </div>
      <Sheet open={isOpen} onOpenChange={(next) => (next ? setOpen(true) : close())}>
        <SheetContent className="w-full sm:max-w-lg">
          {me && (
            <ApplyForm
              provider={provider}
              me={me}
              onCancel={close}
              onSubmitted={() => {
                setSubmitted(true)
                close()
              }}
            />
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}

function ApplyForm({
  provider,
  me,
  onCancel,
  onSubmitted,
}: {
  provider: PublicProvider
  me: Me
  onCancel: () => void
  onSubmitted: () => void
}) {
  const id = useId()
  const [formError, setFormError] = useState<string | null>(null)
  const formErrorRef = useRef<HTMLDivElement>(null)
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ApplyFormValues>({
    resolver: zodResolver(applyFormSchema),
    defaultValues: { listing_ids: [], display_name: me.full_name, experience_note: "" },
  })
  const note = useWatch({ control, name: "experience_note" }) ?? ""

  useEffect(() => {
    if (formError) formErrorRef.current?.focus()
  }, [formError])

  if (!me.email_verified) {
    // D62: lamaran butuh email terverifikasi. Banner email di atas halaman sudah punya tombol kirim ulang.
    return (
      <>
        <SheetHeader className="pr-14">
          <SheetTitle>Verifikasi email dulu</SheetTitle>
          <SheetDescription>
            Lamaran bisa dikirim setelah emailmu terverifikasi. Buka link yang kami kirim ke {me.email}, lalu muat ulang halaman ini.
          </SheetDescription>
        </SheetHeader>
        <SheetFooter className="flex-row justify-end border-t border-border">
          <Button variant="outline" onClick={onCancel}>
            Nanti saja
          </Button>
        </SheetFooter>
      </>
    )
  }

  const submit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      await applyAsWorker(provider.id, toApplicationInput(values))
      onSubmitted()
    } catch (error) {
      setFormError(applyFormError(error, mapApplyError, setError))
    }
  })

  return (
    <>
      <SheetHeader className="pr-14">
        <SheetTitle className="break-words">Lamar ke {provider.display_name}</SheetTitle>
        <SheetDescription>Pemilik usaha meninjau lamaranmu dan memberi kabar lewat email.</SheetDescription>
      </SheetHeader>
      <form
        id={`${id}-form`}
        onSubmit={(e) => void submit(e)}
        noValidate
        aria-label="Lamaran pekerja"
        className="flex flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-4 pb-4"
      >
        {formError && (
          <FormAlert tone="destructive" ref={formErrorRef}>
            {formError}
          </FormAlert>
        )}
        <Controller
          control={control}
          name="listing_ids"
          render={({ field, fieldState }) => (
            <div className="flex flex-col gap-2">
              <ListingChecklist
                name="jasa-lamaran"
                legend="Jasa yang bisa kamu kerjakan"
                listings={provider.listings}
                picked={field.value}
                onChange={(next) => field.onChange(next)}
                inputRef={field.ref}
                describedBy={describedBy(`${id}-jasa-hint`, fieldState.error && `${id}-jasa-error`)}
                disabled={isSubmitting}
              />
              <FieldHint id={`${id}-jasa-hint`}>Pemilik usaha bisa menyesuaikan pilihanmu saat menyetujui.</FieldHint>
              <FieldError id={`${id}-jasa-error`} message={fieldState.error?.message} />
            </div>
          )}
        />
        <TextField
          label="Nama tampilan"
          hint="Nama yang dilihat pemilik usaha dan pelanggan."
          autoComplete="name"
          error={errors.display_name?.message}
          field={register("display_name")}
        />
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-pengalaman`} className="text-sm font-medium">
            Pengalaman (opsional)
          </label>
          <Textarea
            id={`${id}-pengalaman`}
            rows={5}
            maxLength={EXPERIENCE_MAX}
            autoComplete="off"
            aria-invalid={errors.experience_note ? true : undefined}
            aria-describedby={describedBy(`${id}-pengalaman-hint`, errors.experience_note && `${id}-pengalaman-error`)}
            {...register("experience_note")}
          />
          <FieldHint id={`${id}-pengalaman-hint`}>
            Misalnya berapa lama kamu bekerja di bidang ini dan pekerjaan apa saja yang pernah kamu tangani.{" "}
            <span className="tabular-nums">
              {formatAngka(note.length)}/{formatAngka(EXPERIENCE_MAX)}
            </span>
          </FieldHint>
          <FieldError id={`${id}-pengalaman-error`} message={errors.experience_note?.message} />
        </div>
      </form>
      <SheetFooter className="flex-row flex-wrap justify-end border-t border-border">
        <Button variant="outline" disabled={isSubmitting} onClick={onCancel}>
          Batal
        </Button>
        <Button icon={ACTION_ICON.kirim} key="kirim" type="submit" form={`${id}-form`} loading={isSubmitting}>
          {isSubmitting ? "Mengirim…" : "Kirim lamaran"}
        </Button>
      </SheetFooter>
    </>
  )
}
