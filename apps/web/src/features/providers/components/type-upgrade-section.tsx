"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useEffect, useId, useRef, useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"
import { FileDropzone } from "@/components/shared/file-dropzone"
import { StatusBanner } from "@/components/shared/status-banner"
import { Button } from "@/components/ui/button"
import { applyFormError } from "@/features/account/form-error"
import { FieldError } from "@/features/auth/components/field-error"
import { FormAlert } from "@/features/auth/components/form-alert"
import { TextField } from "@/features/auth/components/text-field"
import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"
import { EVIDENCE_ACCEPT, evidenceHint } from "@/features/orders/evidence"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-client"
import { KYC_DOCUMENT_LABEL, PROVIDER_TYPE_OWNER_LABEL } from "@/lib/enum-labels"
import { formatTanggalJam } from "@/lib/time"
import type { ProviderDetail } from "@/types/api/provider"
import { requestBusinessUpgrade } from "../api"
import { useRefreshProvider } from "../queries"
import { BUSINESS_DOCUMENT_TYPES, isBusinessDocument, upgradeState, type UpgradeState } from "../registration"
import { mapUpgradeFormError, upgradeFormSchema, type UpgradeFormValues } from "../schemas"
import { useKycUpload } from "../use-kyc-upload"
import { DocumentList } from "./registration-status"

const SLOT = "upgrade"

/** Yang berubah setelah admin menyetujui (D47). Disebut sebelum mengajukan, supaya pemilik tahu akibatnya. */
const AFTER_APPROVAL = [
  "Kamu bisa menerima lamaran pekerja dan mengelola mereka di halaman Pekerja.",
  "Pesanan bisa ditugaskan ke pekerja lain, dan pesanan terjadwal bisa diberi pendamping.",
  "Nama usaha wajib diisi dan tampil di halaman penyedia.",
  "Selama diperiksa, status verifikasi, jasa yang tayang, dan pesanan yang berjalan tidak terganggu.",
]

/**
 * Tipe usaha dan pengajuan naik ke BUSINESS (D47, PRD Frontend 4.2). Formulirnya dibuka di tempat, bukan
 * Dialog (D263). Turun ke perorangan tidak dibangun di W4a (calon hutang H).
 */
export function TypeUpgradeSection({ provider }: { provider: ProviderDetail }) {
  const state = upgradeState(provider)
  const [open, setOpen] = useState(false)
  const formOpen = state.kind === "needs-document" || (state.kind === "idle" && open)

  return (
    <section aria-labelledby="judul-tipe-usaha" className="flex min-w-0 flex-col gap-5 xl:col-span-2">
      <div className="flex flex-col gap-1">
        <h2 id="judul-tipe-usaha" className="text-h2 font-semibold">
          Tipe usaha
        </h2>
        <p className="text-base">
          Saat ini: <span className="font-semibold">{PROVIDER_TYPE_OWNER_LABEL[provider.provider_type]}</span>
        </p>
      </div>
      <StateView state={state} provider={provider} formOpen={formOpen} onOpen={() => setOpen(true)} />
      {formOpen && (
        <UpgradeForm
          provider={provider}
          documentOnly={state.kind === "needs-document"}
          onDone={() => setOpen(false)}
          onCancel={state.kind === "idle" ? () => setOpen(false) : undefined}
        />
      )}
    </section>
  )
}

function StateView({
  state,
  provider,
  formOpen,
  onOpen,
}: {
  state: UpgradeState
  provider: ProviderDetail
  formOpen: boolean
  onOpen: () => void
}) {
  switch (state.kind) {
    case "business":
      return (
        <p className="text-sm text-muted-foreground">
          Usahamu bisa menerima pekerja. Lamaran dan pekerja aktif dikelola di halaman Pekerja.
        </p>
      )
    case "in-review":
      return (
        <>
          <StatusBanner tone="warning" title="Pengajuan naik tipe sedang diperiksa admin">
            <p>Usahamu tetap berjalan sebagai perorangan sampai admin memutuskan. Hasilnya dikirim lewat email.</p>
          </StatusBanner>
          <DocumentList
            documents={provider.documents.filter((doc) => doc.status === "PENDING" && isBusinessDocument(doc.document_type))}
            label="Dokumen pengajuan naik tipe"
          />
        </>
      )
    case "needs-document":
      return (
        <StatusBanner tone="warning" title="Lengkapi dokumen pengajuan">
          <p>Pengajuan naik tipe sudah tercatat, tapi NPWP atau izin usaha belum masuk. Admin baru bisa memeriksa setelah dokumennya diunggah.</p>
        </StatusBanner>
      )
    case "idle":
      return (
        <>
          <p className="text-sm text-pretty">
            Usaha perorangan dikerjakan sendiri olehmu. Naik ke usaha dengan pekerja kalau kamu ingin menambah orang. Admin
            memeriksa NPWP atau izin usaha lebih dulu.
          </p>
          {state.rejection && (
            <StatusBanner tone="destructive" title="Pengajuan sebelumnya ditolak">
              <p className="break-words">
                {state.rejection.note ? `Catatan admin: ${state.rejection.note}` : "Admin tidak menuliskan alasannya."} Diputus{" "}
                {formatTanggalJam(state.rejection.at)}.
              </p>
            </StatusBanner>
          )}
          <div className="flex flex-col gap-2 rounded-lg bg-muted p-4">
            <h3 className="text-sm font-semibold">Setelah disetujui</h3>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
              {AFTER_APPROVAL.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          {!formOpen && (
            <Button icon={ACTION_ICON.naikTipe} variant="outline" className="self-start" onClick={onOpen}>
              {state.rejection ? "Ajukan naik tipe lagi" : "Ajukan jadi usaha dengan pekerja"}
            </Button>
          )}
        </>
      )
  }
}

/**
 * Dua request berurutan: POST type-upgrade lalu unggah dokumen. Kalau unggah gagal setelah pengajuan
 * tercatat, GET /providers/me menunjukkan dokumen kurang dan formulir tampil lagi hanya untuk dokumennya.
 */
function UpgradeForm({
  provider,
  documentOnly,
  onDone,
  onCancel,
}: {
  provider: ProviderDetail
  documentOnly: boolean
  onDone: () => void
  onCancel?: () => void
}) {
  const id = useId()
  const queue = useKycUpload()
  const refresh = useRefreshProvider()
  const [formError, setFormError] = useState<string | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const formErrorRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const {
    control,
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<UpgradeFormValues>({
    resolver: zodResolver(upgradeFormSchema),
    mode: "onTouched",
    defaultValues: { business_name: provider.business_name ?? "", document_type: "NPWP" },
  })

  useEffect(() => {
    if (!documentOnly) setFocus("business_name")
  }, [documentOnly, setFocus])
  useEffect(() => {
    if (formError) formErrorRef.current?.focus()
  }, [formError])
  // Berkas belum dipilih: fokus ke isian berkas lewat efek, karena ref tidak boleh disentuh di callback kirim.
  const [fileFocus, setFileFocus] = useState(0)
  useEffect(() => {
    if (fileFocus > 0) fileInputRef.current?.focus()
  }, [fileFocus])

  const busy = isSubmitting || queue.busy

  const submit = handleSubmit(async (values) => {
    setFormError(null)
    if (!queue.ready(SLOT)) {
      setFileError("Pilih berkas NPWP atau izin usaha.")
      setFileFocus((n) => n + 1)
      return
    }
    if (!documentOnly) {
      try {
        await requestBusinessUpgrade(values.business_name)
      } catch (error) {
        if (error instanceof ApiError && error.code === "PROVIDER_STATE_CONFLICT") void refresh()
        setFormError(applyFormError(error, mapUpgradeFormError, setError))
        return
      }
    }
    const outcome = await queue.upload([{ slot: SLOT, type: values.document_type }])
    if (outcome.stateChanged) setFormError(outcome.stateChanged)
    else if (!outcome.ok && !documentOnly) await refresh()
    if (outcome.ok) {
      toast.success("Pengajuan naik tipe terkirim.")
      onDone()
    }
  })

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label="Pengajuan naik tipe"
      aria-describedby={formError ? `${id}-form` : undefined}
      className="flex flex-col gap-5 rounded-lg border border-border bg-card p-4 md:p-5"
    >
      {formError && (
        <FormAlert tone="destructive" id={`${id}-form`} ref={formErrorRef}>
          {formError}
        </FormAlert>
      )}
      {!documentOnly && (
        <TextField label="Nama usaha" error={errors.business_name?.message} field={register("business_name")} autoComplete="organization" />
      )}
      <fieldset className="flex flex-col gap-3" aria-describedby={fileError ? `${id}-file-error` : undefined}>
        <legend className="mb-1 text-sm font-medium">Dokumen usaha</legend>
        <Controller
          control={control}
          name="document_type"
          render={({ field }) => (
            <ChoiceList>
              {BUSINESS_DOCUMENT_TYPES.map((type) => (
                <ChoiceRow
                  key={type}
                  type="radio"
                  name={`${id}-document-type`}
                  value={type}
                  checked={field.value === type}
                  onChange={(checked) => checked && field.onChange(type)}
                  title={KYC_DOCUMENT_LABEL[type]}
                />
              ))}
            </ChoiceList>
          )}
        />
        <FileDropzone
          items={queue.items[SLOT] ? [queue.items[SLOT]] : []}
          multiple={false}
          preview
          label="Berkas NPWP atau izin usaha"
          accept={EVIDENCE_ACCEPT}
          hint={evidenceHint(queue.maxMb)}
          disabled={busy}
          inputRef={fileInputRef}
          onAdd={(files) => {
            queue.stage(SLOT, files[0]!)
            setFileError(null)
          }}
          onRemove={() => queue.remove(SLOT)}
        />
        <FieldError id={`${id}-file-error`} message={fileError ?? undefined} />
      </fieldset>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button icon={ACTION_ICON.unggah} type="submit" loading={busy}>
          {busy ? "Mengirim…" : documentOnly ? "Kirim dokumen" : "Kirim pengajuan"}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>
            Batal
          </Button>
        )}
      </div>
    </form>
  )
}
