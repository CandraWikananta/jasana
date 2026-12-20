"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { ErrorState } from "@/components/shared/error-state"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { Stepper } from "@/components/shared/stepper"
import { Skeleton } from "@/components/ui/skeleton"
import { useMe } from "@/features/auth/queries"
import { VerifyEmailFirst } from "@/features/orders/components/verify-email-first"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import { applyProvider } from "../api"
import { useMyProvider, useRefreshProvider } from "../queries"
import { registrationView, type BusinessDocumentType } from "../registration"
import { toApplyInput, toBusinessFormValues } from "../schemas"
import { useKycUpload } from "../use-kyc-upload"
import { BusinessForm } from "./business-form"
import { KycDocumentsStep } from "./kyc-documents-step"
import { PendingStatus, RejectedStatus, SuspendedStatus } from "./registration-status"

/**
 * /usaha/daftar (PRD Frontend 5.8, W4a, R5). Seluruh tampilan diturunkan dari GET /providers/me; state lokal hanya
 * langkah yang sedang dibuka, antrean berkas yang belum dikirim, dan jenis dokumen usaha. Di dalam ResetOnLeave,
 * jadi semuanya dibuang saat halaman ditinggal (D263, D284).
 */
export function RegistrationPage() {
  return (
    <ResetOnLeave>
      <Registration />
    </ResetOnLeave>
  )
}

/** Empat langkah seperti wireframe W09 (usulan D434). */
const STEPS = [
  { id: "tipe", label: "Tipe usaha" },
  { id: "profil", label: "Profil usaha" },
  { id: "dokumen", label: "Dokumen" },
  { id: "status", label: "Status" },
] as const

const TYPE = 0
const PROFILE = 1
const DOCUMENTS = 2
const STATUS = 3

/** Satu kolom formulir di tengah. Lebar isi kartu sekitar 576 sampai 624 px, mendekati DS 3 `max-w-xl`. */
const COLUMN = "mx-auto flex w-full max-w-2xl flex-col gap-6"
const CARD = "rounded-lg border border-border bg-card p-4 sm:p-6 md:p-8"

function Registration() {
  const router = useRouter()
  const { data: me } = useMe()
  const provider = useMyProvider()
  const refresh = useRefreshProvider()
  // Langkah pilihan pemilik; null = langkah bawaan dari status pendaftaran.
  const [chosen, setChosen] = useState<number | null>(null)
  const [emailBlocked, setEmailBlocked] = useState(false)
  // Usulan D435: antrean berkas di induk, supaya selamat saat pindah ke langkah data usaha dan kembali.
  const queue = useKycUpload()
  const [businessType, setBusinessType] = useState<BusinessDocumentType>("NPWP")
  const headingRef = useRef<HTMLHeadingElement>(null)

  const view = provider.data === undefined ? null : registrationView(provider.data)
  const defaultStep = view === "form" ? TYPE : view === "documents" ? DOCUMENTS : STATUS
  // Langkah pilihan hanya berlaku selama boleh: REJECTED hanya ke data usaha, PENDING dan SUSPENDED tidak ke mana-mana.
  const allowed = (step: number) =>
    view === "form" ? step <= PROFILE : view === "documents" ? step <= DOCUMENTS : view === "rejected" ? step <= PROFILE : false
  const step = chosen !== null && allowed(chosen) ? chosen : defaultStep
  const editing = step <= PROFILE && view !== "form"

  useEffect(() => {
    if (view === "verified") router.replace("/usaha")
  }, [view, router])

  // Pindah langkah: fokus ke judul supaya pembaca layar tahu isinya berganti. Membuka Dokumen dari langkah lain
  // memuat ulang dokumen dari server, karena berkas yang sudah masuk hanya disimpan di sana.
  const previous = useRef(step)
  useEffect(() => {
    if (previous.current !== step) {
      headingRef.current?.focus()
      if (step === DOCUMENTS) void refresh()
    }
    previous.current = step
  }, [step, refresh])

  if (provider.isPending || !me) {
    return (
      <div className={COLUMN} aria-busy="true" aria-label="Memuat pendaftaran">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-96 w-full rounded-lg" />
      </div>
    )
  }
  if (provider.isError) {
    const code = provider.error instanceof ApiError ? provider.error.code : null
    return <ErrorState message={getErrorMessage(code)} onRetry={() => void provider.refetch()} />
  }

  // D62: apply butuh email terverifikasi. Juga saat server menolak walau /auth/me masih bilang terverifikasi.
  if (step <= PROFILE && (!me.email_verified || emailBlocked)) {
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
    setChosen(null)
  }

  const data = provider.data ?? null
  const title = view === "pending" || view === "rejected" || view === "suspended" ? "Pendaftaran penyedia" : "Daftar jadi penyedia"
  // Langkah yang sudah lengkap. Data usaha tetap "selesai" selama sudah tersimpan di server, juga saat sedang diubah.
  const isDone = (index: number) => (view === "form" ? index < step : view === "documents" ? index <= PROFILE : index < STATUS)
  // Hanya langkah yang sudah lengkap yang bisa diklik; tanpa pendaftaran tersimpan, langkah profil butuh tipe dulu.
  const canSelect = (index: number) => allowed(index) && (index < step || data !== null)

  let body: React.ReactNode
  if (step <= PROFILE) {
    body = (
      // Satu instance untuk tipe dan profil: isian tidak hilang saat bolak-balik di antara keduanya.
      <BusinessForm
        ariaLabel={step === TYPE ? "Tipe usaha" : "Profil usaha"}
        chooseType
        part={step === TYPE ? "type" : "profile"}
        defaultValues={toBusinessFormValues(editing ? data : null)}
        onSubmit={apply}
        onNext={() => setChosen(PROFILE)}
        onBack={() => setChosen(TYPE)}
        submitLabel={editing ? "Simpan dan lanjut ke dokumen" : "Lanjut ke dokumen"}
        pendingLabel="Menyimpan…"
        onCancel={editing ? () => setChosen(null) : undefined}
      />
    )
  } else if (step === DOCUMENTS && data) {
    body = (
      <KycDocumentsStep
        provider={data}
        queue={queue}
        businessType={businessType}
        onBusinessType={setBusinessType}
        onEditBusiness={() => setChosen(TYPE)}
      />
    )
  } else if (view === "pending" && data) {
    body = <PendingStatus provider={data} email={me.email} />
  } else if (view === "rejected" && data) {
    body = <RejectedStatus provider={data} onFix={() => setChosen(PROFILE)} />
  } else if (view === "suspended") {
    body = <SuspendedStatus />
  } else {
    // VERIFIED: sedang dialihkan ke /usaha.
    body = <Skeleton className="h-48 w-full rounded-lg" />
  }

  return (
    <div className={COLUMN}>
      <h1 ref={headingRef} tabIndex={-1} className="text-h1 font-bold text-balance outline-none">
        {title}
      </h1>
      <Stepper
        label="Langkah pendaftaran"
        steps={STEPS}
        current={step}
        isDone={isDone}
        canSelect={canSelect}
        onSelect={(index) => setChosen(index)}
      />
      <div className={CARD}>{body}</div>
    </div>
  )
}
