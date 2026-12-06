"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useId, useRef, useState } from "react"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { FormAlert } from "@/features/auth/components/form-alert"
import { ApiError } from "@/lib/api-client"
import { getAdminErrorMessage } from "@/lib/error-messages"
import { formatAngka } from "@/lib/format"

const ALL = "SEMUA"

/**
 * Status filter dan halaman antrean di URL (`?status=&halaman=`, D333, usulan D339). Status tak dikenal jatuh
 * ke bawaan antrean, "SEMUA" berarti tanpa filter.
 */
export function useQueueParams<S extends string>(allowed: readonly S[], fallback: S | null) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const raw = params.get("status")
  const status: S | null = raw === ALL ? null : allowed.includes(raw as S) ? (raw as S) : fallback
  const n = Number(params.get("halaman"))
  const page = Number.isInteger(n) && n > 0 ? n : 1
  const href = (next: { status?: S | null; page?: number }) => {
    const s = next.status === undefined ? status : next.status
    const p = next.page ?? 1
    // Parameter lain (misalnya `?jenis=` di /admin/usulan) dipertahankan.
    const query = new URLSearchParams(params)
    query.delete("status")
    query.delete("halaman")
    if (s !== fallback) query.set("status", s ?? ALL)
    if (p > 1) query.set("halaman", String(p))
    const qs = query.toString()
    return qs ? `${pathname}?${qs}` : pathname
  }
  return { status, page, href, setStatus: (s: S | null) => router.replace(href({ status: s }), { scroll: false }) }
}

/**
 * Tab status yang selalu terlihat (usulan D375): untuk antrean dengan sedikit status, supaya status penting
 * seperti Gagal tinggal satu klik, tidak tersembunyi di Select. Bergulir mendatar di HP.
 */
export function StatusTabs<S extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: S | null
  options: readonly { value: S; label: string }[]
  onChange: (value: S | null) => void
  label: string
}) {
  return (
    <Tabs value={value ?? ALL} onValueChange={(next) => onChange(next === ALL ? null : (next as S))}>
      <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <TabsList aria-label={label}>
          {options.map((o) => (
            <TabsTrigger key={o.value} value={o.value} className="flex-none px-4">
              {o.label}
            </TabsTrigger>
          ))}
          <TabsTrigger value={ALL} className="flex-none px-4">
            Semua
          </TabsTrigger>
        </TabsList>
      </div>
    </Tabs>
  )
}

/** Select status di atas tabel. "Semua status" hanya kalau endpoint-nya menerima tanpa filter. */
export function StatusFilter<S extends string>({
  value,
  options,
  onChange,
  allowAll = true,
}: {
  value: S | null
  options: readonly { value: S; label: string }[]
  onChange: (value: S | null) => void
  allowAll?: boolean
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-2 sm:w-64">
      <Label htmlFor={id}>Status</Label>
      <Select value={value ?? ALL} onValueChange={(next) => onChange(next === ALL ? null : (next as S))}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
          {allowAll && <SelectItem value={ALL}>Semua status</SelectItem>}
        </SelectContent>
      </Select>
    </div>
  )
}

export const REASON_MIN = 5
export const REASON_MAX = 1000
const REASON_COUNTER_FROM = 800

/** Alasan penolakan, batasnya sama dengan skema backend (5 sampai 1000 karakter). */
export function reasonError(value: string): string | null {
  const length = value.trim().length
  if (length === 0) return "Tulis alasan penolakan"
  if (length < REASON_MIN) return `Alasan minimal ${REASON_MIN} karakter`
  return null
}

/** Isian alasan di tempat (usulan D338). Galat tampil setelah pengguna menekan tombol, bukan per ketukan. */
export function ReasonField({
  value,
  onChange,
  error,
  disabled,
  label = "Alasan penolakan",
  hint,
  inputRef,
}: {
  value: string
  onChange: (value: string) => void
  error: string | null
  disabled?: boolean
  label?: string
  hint?: string
  inputRef?: React.Ref<HTMLTextAreaElement>
}) {
  const id = useId()
  const hintId = useId()
  const counterId = useId()
  const errorId = useId()
  const counted = value.length >= REASON_COUNTER_FROM
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {hint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      <Textarea
        ref={inputRef}
        id={id}
        name="alasan"
        rows={4}
        autoComplete="off"
        maxLength={REASON_MAX}
        value={value}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hint ? hintId : null, counted ? counterId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {counted && (
        <p id={counterId} className="text-xs text-muted-foreground tabular-nums">
          {formatAngka(value.length)}/{formatAngka(REASON_MAX)}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

export interface PendingDecision {
  title: string
  description: React.ReactNode
  confirmLabel: string
  pendingLabel: string
  destructive?: boolean
  /** Melempar galat API; pesannya tampil di dialog dan dialog tetap terbuka. */
  run: () => Promise<void>
  /** Kalimat galat selain sudut pandang admin (dipakai Kelola pekerja, W4c). */
  errorMessage?: (error: unknown) => string
}

/**
 * AlertDialog konfirmasi setiap putusan admin (usulan D338), pola useActionRunner (order-action-bar.tsx):
 * tombol Kembali, label proses "…", galat di dalam dialog, tidak bisa ditutup saat berjalan.
 */
export function DecisionDialog({ decision, onClose }: { decision: PendingDecision | null; onClose: () => void }) {
  const [running, setRunning] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const failureRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (failure) failureRef.current?.focus()
  }, [failure])

  async function confirm() {
    if (!decision) return
    setFailure(null)
    setRunning(true)
    try {
      await decision.run()
      onClose()
    } catch (err) {
      setFailure(decision.errorMessage ? decision.errorMessage(err) : getAdminErrorMessage(err instanceof ApiError ? err.code : null))
    } finally {
      setRunning(false)
    }
  }

  return (
    <AlertDialog
      open={decision !== null}
      onOpenChange={(open) => {
        if (running || open) return
        setFailure(null)
        onClose()
      }}
    >
      {decision && (
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{decision.title}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="flex flex-col gap-3">{decision.description}</div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          {failure && (
            <FormAlert tone="destructive" ref={failureRef}>
              {failure}
            </FormAlert>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={running}>Kembali</AlertDialogCancel>
            <Button variant={decision.destructive ? "destructive" : "primary"} loading={running} onClick={() => void confirm()}>
              {running ? decision.pendingLabel : decision.confirmLabel}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  )
}

/** Baris label-nilai di Sheet detail. */
export function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium break-words">{children}</dd>
    </div>
  )
}
