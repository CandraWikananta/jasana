"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { ErrorState } from "@/components/shared/error-state"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { Skeleton } from "@/components/ui/skeleton"
import { useMe } from "@/features/auth/queries"
import { VerifyEmailFirst } from "@/features/orders/components/verify-email-first"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import type { ProviderDetail } from "@/types/api/provider"
import { applyProvider } from "../api"
import { useMyProvider, useRefreshProvider } from "../queries"
import { registrationView, type RegistrationView } from "../registration"
import { toApplyInput, toBusinessFormValues } from "../schemas"
import { BusinessForm } from "./business-form"
import { KycDocumentsStep } from "./kyc-documents-step"
import { PendingStatus, RejectedStatus, SuspendedStatus } from "./registration-status"

/**
 * /usaha/daftar (PRD Frontend 5.8, W4a). Seluruh tampilan diturunkan dari GET /providers/me; satu-satunya
 * state lokal adalah "sedang mengubah data usaha" untuk DRAFT dan REJECTED. Di dalam ResetOnLeave, jadi
 * formulir dan berkas terpilih dibuang saat halaman ditinggal (D263, D284).
 */
export function RegistrationPage() {
  return (
    <ResetOnLeave>
      <Registration />
    </ResetOnLeave>
  )
}

const STEP: Partial<Record<RegistrationView | "editing", string>> = {
  form: "Langkah 1 dari 2: data usaha",
  editing: "Langkah 1 dari 2: data usaha",
  documents: "Langkah 2 dari 2: dokumen",
}

function Registration() {
  const router = useRouter()
  const { data: me } = useMe()
  const provider = useMyProvider()
  const refresh = useRefreshProvider()
  const [editing, setEditing] = useState(false)
  const [emailBlocked, setEmailBlocked] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const view = provider.data === undefined ? null : registrationView(provider.data)
  const shown = editing && (view === "documents" || view === "rejected") ? "editing" : view

  useEffect(() => {
    if (view === "verified") router.replace("/usaha")
  }, [view, router])

  // Pindah langkah: fokus ke judul, supaya pembaca layar tahu isinya berganti dan fokus tidak jatuh ke body.
  const previous = useRef(shown)
  useEffect(() => {
    if (previous.current !== null && previous.current !== shown) headingRef.current?.focus()
    previous.current = shown
  }, [shown])

  if (provider.isPending || !me) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true" aria-label="Memuat pendaftaran">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-24 w-full max-w-2xl rounded-lg" />
        <Skeleton className="h-72 w-full max-w-2xl rounded-lg" />
      </div>
    )
  }
  if (provider.isError) {
    const code = provider.error instanceof ApiError ? provider.error.code : null
    return <ErrorState message={getErrorMessage(code)} onRetry={() => void provider.refetch()} />
  }

  // D62: apply butuh email terverifikasi. Juga saat server menolak walau /auth/me masih bilang terverifikasi.
  if ((shown === "form" || shown === "editing") && (!me.email_verified || emailBlocked)) {
    return (
      <VerifyEmailFirst
        email={me.email}
        withResend={me.email_verified}
        backHref="/"
        purpose="Pendaftaran penyedia bisa dikirim"
        backLabel="Kembali ke beranda"
      />
    )
  }

  async function apply(values: Parameters<typeof toApplyInput>[0], point: Parameters<typeof toApplyInput>[1]) {
    try {
      await applyProvider(toApplyInput(values, point))
    } catch (error) {
      if (error instanceof ApiError && error.code === "EMAIL_NOT_VERIFIED") {
        setEmailBlocked(true)
        return
      }
      // Pengajuan sudah berubah (diputus admin, atau dikirim dari tab lain): tampilkan keadaan terbaru.
      if (error instanceof ApiError && error.code === "PROVIDER_STATE_CONFLICT") void refresh()
      throw error
    }
    await refresh()
    setEditing(false)
  }

  const data = provider.data ?? null
  const title = shown === "pending" || shown === "rejected" || shown === "suspended" ? "Pendaftaran penyedia" : "Daftar jadi penyedia"

  return (
    <div className="flex w-full flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 ref={headingRef} tabIndex={-1} className="text-h1 font-bold text-balance outline-none">
          {title}
        </h1>
        {shown && STEP[shown] && <p className="text-base text-muted-foreground">{STEP[shown]}</p>}
      </header>
      <Body view={shown} provider={data} email={me.email} onApply={apply} onEdit={() => setEditing(true)} onCancelEdit={() => setEditing(false)} />
    </div>
  )
}

function Body({
  view,
  provider,
  email,
  onApply,
  onEdit,
  onCancelEdit,
}: {
  view: RegistrationView | "editing" | null
  provider: ProviderDetail | null
  email: string
  onApply: React.ComponentProps<typeof BusinessForm>["onSubmit"]
  onEdit: () => void
  onCancelEdit: () => void
}) {
  switch (view) {
    case "form":
      return (
        <BusinessForm
          ariaLabel="Data usaha"
          chooseType
          defaultValues={toBusinessFormValues(null)}
          onSubmit={onApply}
          submitLabel="Lanjut ke dokumen"
          pendingLabel="Menyimpan…"
        />
      )
    case "editing":
      return (
        <BusinessForm
          ariaLabel="Data usaha"
          chooseType
          defaultValues={toBusinessFormValues(provider)}
          onSubmit={onApply}
          submitLabel="Simpan dan lanjut ke dokumen"
          pendingLabel="Menyimpan…"
          onCancel={onCancelEdit}
        />
      )
    case "documents":
      return <KycDocumentsStep provider={provider!} onEditBusiness={onEdit} />
    case "pending":
      return <PendingStatus provider={provider!} email={email} />
    case "rejected":
      return <RejectedStatus provider={provider!} onFix={onEdit} />
    case "suspended":
      return <SuspendedStatus />
    default:
      // VERIFIED: sedang dialihkan ke /usaha.
      return <Skeleton className="h-48 w-full max-w-2xl rounded-lg" />
  }
}
