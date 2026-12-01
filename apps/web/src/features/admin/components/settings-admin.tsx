"use client"

import { useQueryClient } from "@tanstack/react-query"
import { History } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { ErrorState } from "@/components/shared/error-state"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { FormAlert } from "@/features/auth/components/form-alert"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import { formatAngka } from "@/lib/format"
import { qk } from "@/lib/query-keys"
import { formatTanggalJam } from "@/lib/time"
import { cn } from "@/lib/utils"
import type { SettingDto, SettingKey } from "@/types/api/admin"
import { useAdminSettings, usePatchSettings } from "../queries"
import { SETTING_GROUPS, SETTING_META } from "../setting-meta"
import {
  changedKeys,
  draftChanges,
  formatSettingValue,
  serverSettingErrors,
  toPatch,
  validateDraft,
  type SettingDraft,
  type SettingErrors,
} from "../settings-rules"
import { DecisionDialog, type PendingDecision } from "./admin-shared"

const inputId = (key: SettingKey) => `setelan-${key}`

/**
 * /admin/pengaturan (PRD Frontend 5.17, D181, D199). Satu formulir untuk 25 parameter: isian yang berubah
 * ditandai, bar simpan menempel selama ada perubahan, dialog berisi daftar lama ke baru, lalu SATU PATCH atomik.
 * Isian dibuang saat halaman ditinggal (D263, D284).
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
        <SettingsForm settings={data} />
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
          <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex gap-4">
                <Skeleton className="h-11 flex-2" />
                <Skeleton className="h-11 flex-1" />
                <Skeleton className="h-11 flex-1" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function SettingsForm({ settings }: { settings: SettingDto[] }) {
  const client = useQueryClient()
  const patch = usePatchSettings()
  const [draft, setDraft] = useState<SettingDraft>({})
  // Galat isian tampil setelah isian ditinggalkan atau setelah Simpan ditekan (DS 10), bukan per ketukan.
  const [touched, setTouched] = useState<Partial<Record<SettingKey, true>>>({})
  const [submitted, setSubmitted] = useState(false)
  const [serverErrors, setServerErrors] = useState<SettingErrors>({})
  const [summary, setSummary] = useState<string | null>(null)
  const [summaryKey, setSummaryKey] = useState(0)
  const [decision, setDecision] = useState<PendingDecision | null>(null)
  const summaryRef = useRef<HTMLDivElement>(null)

  const byKey = new Map(settings.map((s) => [s.key, s]))
  const changed = changedKeys(settings, draft)
  const clientErrors = validateDraft(settings, draft)
  const shown: SettingErrors = { ...serverErrors }
  for (const key of changed) if ((submitted || touched[key]) && clientErrors[key]) shown[key] = clientErrors[key]
  const errorKeys = settings.map((s) => s.key).filter((key) => shown[key])

  // Menutup tab atau memuat ulang dengan perubahan yang belum disimpan meminta konfirmasi peramban. Pindah halaman
  // di dalam aplikasi tidak ditahan: isian memang dibuang saat halaman ditinggal (D263, D284).
  const dirty = changed.length > 0
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  // Ringkasan galat difokus setiap kali Simpan gagal (pedoman ringkasan galat), termasuk percobaan berikutnya.
  useEffect(() => {
    if (summaryKey > 0) summaryRef.current?.focus()
  }, [summaryKey])

  function edit(key: SettingKey, value: string) {
    setDraft((d) => ({ ...d, [key]: value }))
    setServerErrors((errors) => {
      const rest = { ...errors }
      delete rest[key]
      return rest
    })
  }

  function reset() {
    setDraft({})
    setTouched({})
    setSubmitted(false)
    setServerErrors({})
    setSummary(null)
    setSummaryKey(0)
  }

  function save() {
    setSubmitted(true)
    setSummary(null)
    if (Object.keys(clientErrors).length > 0) {
      setSummaryKey((n) => n + 1)
      return
    }
    const changes = draftChanges(settings, draft)
    setDecision({
      title: changes.length === 1 ? "Simpan 1 perubahan?" : `Simpan ${formatAngka(changes.length)} perubahan?`,
      description: (
        <>
          <ul className="flex flex-col gap-2">
            {changes.map((c) => (
              <li key={c.key} className="flex flex-col gap-0.5 rounded-md bg-muted px-3 py-2">
                <span className="font-medium text-foreground">{SETTING_META[c.key].label}</span>
                <span className="tabular-nums">
                  <span className="line-through">{formatSettingValue(c.key, c.from)}</span>
                  <span aria-hidden>{" → "}</span>
                  <span className="sr-only"> menjadi </span>
                  <span className="font-semibold text-foreground">{formatSettingValue(c.key, c.to)}</span>
                </span>
              </li>
            ))}
          </ul>
          <p>Perubahan langsung berlaku untuk seluruh pengguna.</p>
        </>
      ),
      confirmLabel: "Simpan perubahan",
      pendingLabel: "Menyimpan…",
      run: async () => {
        try {
          const next = await patch.mutateAsync([toPatch(changes)])
          client.setQueryData(qk.admin.settings, next)
          reset()
          toast.success("Pengaturan disimpan")
        } catch (err) {
          // Galat ditaruh di baris dan ringkasan halaman, bukan di dialog: admin perlu memperbaiki isiannya.
          const mapped = serverSettingErrors(err, draft, settings)
          setServerErrors(mapped.rows)
          setSummary(mapped.summary)
          setSummaryKey((n) => n + 1)
        }
      },
    })
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
      className="flex flex-col gap-8"
    >
      {summaryKey > 0 && (summary !== null || errorKeys.length > 0) && (
        <FormAlert tone="destructive" ref={summaryRef} title={summary ?? "Ada isian yang belum sesuai"}>
          {errorKeys.length > 0 && (
            <ul className="flex flex-col gap-1">
              {errorKeys.map((key) => (
                <li key={key}>
                  <a href={`#${inputId(key)}`} className="rounded-sm underline underline-offset-4 outline-none hover:no-underline focus-visible:ring-2 focus-visible:ring-ring">
                    {`${SETTING_META[key].label}: ${shown[key]}`}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </FormAlert>
      )}
      {SETTING_GROUPS.map((group) => {
        const rows = settings.filter((s) => SETTING_META[s.key]?.group === group.id)
        if (rows.length === 0) return null
        return (
          <section key={group.id} aria-labelledby={`kelompok-${group.id}`} className="flex flex-col gap-3">
            <h2 id={`kelompok-${group.id}`} className="text-h3 font-semibold">
              {group.title}
            </h2>
            <Table label={group.title} className="table-fixed">
              <colgroup>
                <col className="w-80" />
                <col className="w-56" />
                <col className="w-44" />
                <col className="w-48" />
              </colgroup>
              <TableHeader>
                <TableRow>
                  <TableHead>Parameter</TableHead>
                  <TableHead>Nilai</TableHead>
                  <TableHead>Rentang</TableHead>
                  <TableHead>Terakhir diubah</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((s) => (
                  <SettingRow
                    key={s.key}
                    setting={byKey.get(s.key)!}
                    value={draft[s.key] ?? String(s.value)}
                    changed={changed.includes(s.key)}
                    error={shown[s.key]}
                    disabled={patch.isPending}
                    onChange={(v) => edit(s.key, v)}
                    onBlur={() => setTouched((t) => ({ ...t, [s.key]: true }))}
                  />
                ))}
              </TableBody>
            </Table>
          </section>
        )
      })}
      {changed.length > 0 && (
        // Menempel di bawah layar selama ada perubahan. Isian diberi scroll-margin supaya fokus tidak tertutup bar.
        <div className="sticky bottom-0 z-10 -mx-4 flex flex-col gap-3 border-t border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between md:-mx-6 md:px-6">
          <p className="text-sm font-medium" role="status">
            {changed.length === 1 ? "1 perubahan belum disimpan" : `${formatAngka(changed.length)} perubahan belum disimpan`}
          </p>
          <div className="flex gap-3">
            <Button type="button" variant="outline" size="sm" disabled={patch.isPending} onClick={reset}>
              Batalkan
            </Button>
            <Button type="submit" size="sm" disabled={patch.isPending}>
              Simpan perubahan
            </Button>
          </div>
        </div>
      )}
      <DecisionDialog decision={decision} onClose={() => setDecision(null)} />
    </form>
  )
}

function SettingRow({
  setting: s,
  value,
  changed,
  error,
  disabled,
  onChange,
  onBlur,
}: {
  setting: SettingDto
  value: string
  changed: boolean
  error: string | undefined
  disabled: boolean
  onChange: (value: string) => void
  onBlur: () => void
}) {
  const meta = SETTING_META[s.key]
  const id = inputId(s.key)
  const unit = meta.unit === "rupiah" ? null : meta.unit
  return (
    <TableRow className={cn(changed && "bg-warning-surface")}>
      <TableCell className="whitespace-normal">
        <label htmlFor={id} className="font-medium">
          {meta.label}
        </label>
        <p id={`${id}-keterangan`} className="mt-0.5 text-sm text-muted-foreground">
          {meta.hint}
        </p>
      </TableCell>
      <TableCell className="whitespace-normal">
        <div className="flex items-center gap-2">
          {meta.unit === "rupiah" && <span className="text-sm text-muted-foreground">Rp</span>}
          <Input
            id={id}
            name={s.key}
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
            aria-invalid={error ? true : undefined}
            aria-describedby={[`${id}-keterangan`, changed ? `${id}-sebelumnya` : null, error ? `${id}-galat` : null].filter(Boolean).join(" ")}
            className="w-32 scroll-mb-32 tabular-nums"
          />
          {unit && <span className="text-sm text-muted-foreground">{unit}</span>}
        </div>
        {changed && (
          <p id={`${id}-sebelumnya`} className="mt-1.5 flex items-center gap-1.5 text-sm text-muted-foreground">
            <History aria-hidden className="size-4 shrink-0" />
            {`Sebelumnya ${formatSettingValue(s.key, s.value)}`}
          </p>
        )}
        {error && (
          <p id={`${id}-galat`} className="mt-1.5 text-sm font-medium text-destructive">
            {error}
          </p>
        )}
      </TableCell>
      <TableCell className="whitespace-normal text-sm tabular-nums">
        <span className="block">{`${formatSettingValue(s.key, s.min)} sampai ${formatSettingValue(s.key, s.max)}`}</span>
        <span className="block text-muted-foreground">{`Bawaan ${formatSettingValue(s.key, s.default_value)}`}</span>
      </TableCell>
      <TableCell className="whitespace-normal text-sm">
        {s.source === "DATABASE" && s.updated_at ? (
          <>
            <span className="block">{formatTanggalJam(s.updated_at)}</span>
            {s.updated_by && <span className="block text-muted-foreground">{s.updated_by.full_name}</span>}
          </>
        ) : (
          <span className="text-muted-foreground">Masih nilai bawaan</span>
        )}
      </TableCell>
    </TableRow>
  )
}
