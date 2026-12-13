"use client"

import { useQueryClient } from "@tanstack/react-query"
import { CircleHelp } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"
import { toast } from "sonner"
import { ErrorState } from "@/components/shared/error-state"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Skeleton } from "@/components/ui/skeleton"
import { FormAlert } from "@/features/auth/components/form-alert"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import { qk } from "@/lib/query-keys"
import { formatTanggalJam } from "@/lib/time"
import type { SettingDto, SettingKey } from "@/types/api/admin"
import { useAdminSettings, usePatchSettings } from "../queries"
import { SETTING_GROUPS, SETTING_META } from "../setting-meta"
import { formatSettingValue, serverSettingErrors, validateOne } from "../settings-rules"
import { AdminDetailDialog, useRetained } from "./admin-shared"

/**
 * /admin/pengaturan (PRD Frontend 5.17, D181, D199). Usulan D420 (R3, merevisi D347): tiap baris hanya nama dan
 * nilai parameter; keterangan (rentang, bawaan, terakhir diubah) di Popover yang dibuka dengan klik atau keyboard,
 * dan pengubahan satu parameter di Dialog dengan langkah konfirmasi lama → baru di dalamnya, lalu PATCH satu kunci.
 */
export function SettingsAdmin() {
  return (
    <ResetOnLeave>
      <SettingsView />
    </ResetOnLeave>
  )
}

function SettingsView() {
  const { data, error, isPending, refetch } = useAdminSettings()
  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-h1 font-bold text-balance">Pengaturan</h1>
        <p className="text-sm text-muted-foreground">Parameter yang dipakai sistem saat ini. Perubahan langsung berlaku untuk seluruh pengguna.</p>
      </div>
      {isPending ? (
        <SettingsSkeleton />
      ) : !data ? (
        <ErrorState message={getErrorMessage(error instanceof ApiError ? error.code : null)} onRetry={() => void refetch()} />
      ) : (
        <SettingsList settings={data} />
      )}
    </div>
  )
}

function SettingsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Memuat pengaturan" className="flex flex-col gap-6">
      {[0, 1].map((group) => (
        <div key={group} className="flex flex-col gap-3">
          <Skeleton className="h-7 w-56" />
          <div className="flex flex-col rounded-lg border border-border bg-card">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center gap-4 border-b border-border px-4 py-3 last:border-0">
                <Skeleton className="h-5 flex-1" />
                <Skeleton className="h-5 w-24" />
                <Skeleton className="size-11" />
                <Skeleton className="h-9 w-20" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function SettingsList({ settings }: { settings: SettingDto[] }) {
  const [editing, setEditing] = useState<SettingKey | null>(null)
  return (
    <div className="flex flex-col gap-8">
      {SETTING_GROUPS.map((group) => {
        const rows = settings.filter((s) => SETTING_META[s.key]?.group === group.id)
        if (rows.length === 0) return null
        return (
          <section key={group.id} aria-labelledby={`kelompok-${group.id}`} className="flex flex-col gap-3">
            <h2 id={`kelompok-${group.id}`} className="text-h3 font-semibold">
              {group.title}
            </h2>
            <ul className="flex flex-col rounded-lg border border-border bg-card">
              {rows.map((s) => (
                <SettingRow key={s.key} setting={s} onEdit={() => setEditing(s.key)} />
              ))}
            </ul>
          </section>
        )
      })}
      <SettingEditDialog settings={settings} editing={editing} onClose={() => setEditing(null)} />
    </div>
  )
}

function SettingRow({ setting: s, onEdit }: { setting: SettingDto; onEdit: () => void }) {
  const meta = SETTING_META[s.key]
  return (
    <li className="flex items-center gap-2 border-b border-border px-4 py-2 last:border-0 sm:gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-4">
        <span className="min-w-0 flex-1 font-medium break-words">{meta.label}</span>
        <span className="text-sm font-semibold tabular-nums sm:w-36 sm:text-right sm:text-base">{formatSettingValue(s.key, s.value)}</span>
      </div>
      <SettingInfo setting={s} />
      <Button variant="outline" size="sm" icon={ACTION_ICON.ubah} onClick={onEdit}>
        Ubah<span className="sr-only">{` ${meta.label}`}</span>
      </Button>
    </li>
  )
}

/** Keterangan parameter (usulan D420): Popover, bukan Tooltip, supaya bisa dibuka dengan ketukan di HP. */
function SettingInfo({ setting: s }: { setting: SettingDto }) {
  const meta = SETTING_META[s.key]
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Keterangan ${meta.label}`}>
          <CircleHelp aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label={`Keterangan ${meta.label}`} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <p className="font-semibold">{meta.label}</p>
          <p className="text-muted-foreground">{meta.hint}</p>
        </div>
        <dl className="flex flex-col gap-2">
          <InfoRow label="Rentang">{`${formatSettingValue(s.key, s.min)} sampai ${formatSettingValue(s.key, s.max)}`}</InfoRow>
          <InfoRow label="Bawaan">{formatSettingValue(s.key, s.default_value)}</InfoRow>
          <InfoRow label="Terakhir diubah">
            {s.source === "DATABASE" && s.updated_at
              ? `${formatTanggalJam(s.updated_at)}${s.updated_by ? ` oleh ${s.updated_by.full_name}` : ""}`
              : "Masih nilai bawaan"}
          </InfoRow>
        </dl>
      </PopoverContent>
    </Popover>
  )
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  )
}

type Step = "isi" | "konfirmasi"

/**
 * Dialog ubah satu parameter. Langkah isi: nilai, rentang, galat di isian (validasi di browser saat Simpan, galat
 * server diarahkan ke isian yang sama). Langkah konfirmasi (D347 dipertahankan): lama → baru dan "Perubahan
 * langsung berlaku untuk seluruh pengguna". Tidak bisa ditutup selama PATCH berjalan.
 */
function SettingEditDialog({ settings, editing, onClose }: { settings: SettingDto[]; editing: SettingKey | null; onClose: () => void }) {
  // Kunci terakhir tetap dipakai selama dialog menutup, supaya animasi keluar punya isi.
  const retained = useRetained(editing)
  const setting = settings.find((s) => s.key === retained) ?? null
  const open = editing !== null
  const client = useQueryClient()
  const patch = usePatchSettings()
  const formId = useId()
  const inputId = useId()
  const [value, setValue] = useState("")
  const [step, setStep] = useState<Step>("isi")
  const [error, setError] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  // Penghitung fokus: efek memindah fokus setiap kali langkah berganti atau galat datang (bukan setState di efek).
  const [focusTick, setFocusTick] = useState<{ target: "isian" | "konfirmasi"; n: number }>({ target: "isian", n: 0 })
  const confirmRef = useRef<HTMLDivElement>(null)
  const [openedFor, setOpenedFor] = useState<SettingKey | null>(null)

  // Isian diisi ulang setiap dialog dibuka untuk parameter lain (state turunan saat render, bukan efek).
  const currentKey = open && setting ? setting.key : null
  if (currentKey !== openedFor) {
    setOpenedFor(currentKey)
    if (currentKey && setting) {
      setValue(String(setting.value))
      setStep("isi")
      setError(null)
      setFailure(null)
    }
  }

  useEffect(() => {
    if (focusTick.n === 0) return
    if (focusTick.target === "isian") document.getElementById(inputId)?.focus()
    else confirmRef.current?.focus()
  }, [focusTick, inputId])

  if (!setting) return null
  const meta = SETTING_META[setting.key]
  const hintId = `${inputId}-rentang`
  const errorId = `${inputId}-galat`
  const unit = meta.unit === "rupiah" ? null : meta.unit

  function next(e: React.FormEvent) {
    e.preventDefault()
    if (!setting) return
    const message = validateOne(settings, setting.key, value)
    setError(message)
    setFailure(null)
    if (message) {
      setFocusTick((t) => ({ target: "isian", n: t.n + 1 }))
      return
    }
    setStep("konfirmasi")
    setFocusTick((t) => ({ target: "konfirmasi", n: t.n + 1 }))
  }

  function back() {
    setStep("isi")
    setFocusTick((t) => ({ target: "isian", n: t.n + 1 }))
  }

  async function save() {
    if (!setting) return
    try {
      const saved = await patch.mutateAsync([{ [setting.key]: Number(value) }])
      client.setQueryData(qk.admin.settings, saved)
      toast.success("Pengaturan disimpan")
      onClose()
    } catch (err) {
      const mapped = serverSettingErrors(err, { [setting.key]: value }, settings)
      setError(mapped.rows[setting.key] ?? null)
      setFailure(mapped.rows[setting.key] ? null : mapped.summary)
      setStep("isi")
      setFocusTick((t) => ({ target: "isian", n: t.n + 1 }))
    }
  }

  const footer =
    step === "isi" ? (
      <>
        <Button variant="outline" onClick={onClose}>
          Batal
        </Button>
        {/* `key` sendiri supaya React tidak memakai ulang tombol ini sebagai tombol konfirmasi (jebakan W7b). */}
        <Button key="simpan" type="submit" form={formId} icon={ACTION_ICON.simpan}>
          Simpan
        </Button>
      </>
    ) : (
      <>
        <Button variant="outline" disabled={patch.isPending} onClick={back}>
          Kembali
        </Button>
        <Button key="konfirmasi" icon={ACTION_ICON.simpan} loading={patch.isPending} onClick={() => void save()}>
          {patch.isPending ? "Menyimpan…" : "Simpan perubahan"}
        </Button>
      </>
    )

  return (
    <AdminDetailDialog
      open={open}
      onClose={onClose}
      busy={patch.isPending}
      title={step === "isi" ? `Ubah ${meta.label}` : "Simpan perubahan ini?"}
      description={step === "isi" ? meta.hint : undefined}
      footer={footer}
    >
      {step === "isi" ? (
        <form id={formId} noValidate onSubmit={next} className="flex flex-col gap-4">
          {failure && <FormAlert tone="destructive">{failure}</FormAlert>}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={inputId} className="text-sm font-medium">
              Nilai baru
            </label>
            <div className="flex items-center gap-2">
              {meta.unit === "rupiah" && <span className="text-sm text-muted-foreground">Rp</span>}
              <Input
                id={inputId}
                name={setting.key}
                inputMode="numeric"
                autoComplete="off"
                spellCheck={false}
                value={value}
                onChange={(e) => {
                  setValue(e.target.value)
                  setError(null)
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={[hintId, error ? errorId : null].filter(Boolean).join(" ")}
                className="w-40 tabular-nums"
              />
              {unit && <span className="text-sm text-muted-foreground">{unit}</span>}
            </div>
            <p id={hintId} className="text-sm text-muted-foreground tabular-nums">
              {`Rentang ${formatSettingValue(setting.key, setting.min)} sampai ${formatSettingValue(setting.key, setting.max)}. Nilai sekarang ${formatSettingValue(setting.key, setting.value)}, bawaan ${formatSettingValue(setting.key, setting.default_value)}.`}
            </p>
            {error && (
              <p id={errorId} className="text-sm font-medium text-destructive">
                {error}
              </p>
            )}
          </div>
        </form>
      ) : (
        <div ref={confirmRef} tabIndex={-1} className="flex flex-col gap-3 text-sm text-muted-foreground outline-none">
          <div className="flex flex-col gap-0.5 rounded-md bg-muted px-3 py-2">
            <span className="font-medium text-foreground">{meta.label}</span>
            <span className="tabular-nums">
              <span className="line-through">{formatSettingValue(setting.key, setting.value)}</span>
              <span aria-hidden>{" → "}</span>
              <span className="sr-only"> menjadi </span>
              <span className="font-semibold text-foreground">{formatSettingValue(setting.key, Number(value))}</span>
            </span>
          </div>
          <p>Perubahan langsung berlaku untuk seluruh pengguna.</p>
        </div>
      )}
    </AdminDetailDialog>
  )
}
