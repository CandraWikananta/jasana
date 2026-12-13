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
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { FormAlert } from "@/features/auth/components/form-alert"
import { ApiError } from "@/lib/api-client"
import { getAdminErrorMessage } from "@/lib/error-messages"
import { formatAngka } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { LucideIcon } from "lucide-react"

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
  /** Ikon tombol konfirmasi, sama dengan ikon aksi pemicunya (usulan D402). */
  icon?: LucideIcon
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
            <Button
              variant={decision.destructive ? "destructive" : "primary"}
              icon={decision.icon}
              loading={running}
              onClick={() => void confirm()}
            >
              {running ? decision.pendingLabel : decision.confirmLabel}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  )
}

/**
 * Baris terakhir yang dipilih tetap dipakai selama dialog menutup, supaya animasi keluar punya isi.
 * Pola state turunan React (setState saat render dengan syarat), bukan ref yang dibaca saat render.
 */
export function useRetained<T>(value: T | null): T | null {
  const [kept, setKept] = useState(value)
  if (value !== null && value !== kept) setKept(value)
  return value ?? kept
}

/**
 * Rincian antrean admin di Dialog (usulan D403), pengganti Sheet kanan: 512 px (`md`) atau 672 px (`lg`)
 * untuk rincian berisi dokumen atau formulir. Kepala dan kaki tetap terlihat, isinya digulir. Di bawah
 * 640 px Dialog menjadi sheet bawah dan toast pindah ke atas (D393, dari DialogContent). Tidak bisa
 * ditutup selama `busy`. Fokus kembali ke tombol pemicu; kalau barisnya sudah hilang dari tabel setelah
 * putusan, fokus ke region tabel (D333), lalu ke konten utama, tidak pernah jatuh ke body.
 */
export function AdminDetailDialog({
  open,
  onClose,
  busy = false,
  size = "md",
  title,
  description,
  children,
  footer,
  focusField = false,
}: {
  open: boolean
  onClose: () => void
  busy?: boolean
  size?: "md" | "lg"
  /**
   * Formulir katalog (usulan D419): fokus awal ke isian pertama tanpa memilih isinya. Bawaan Radix memilih teks
   * isian pertama, sehingga ketikan pertama menimpa nilai lama (perilaku FormSheet sebelumnya).
   */
  focusField?: boolean
  title: React.ReactNode
  description?: React.ReactNode
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  const trigger = useRef<HTMLElement | null>(null)
  const region = useRef<HTMLElement | null>(null)
  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent
        className={cn("sm:max-h-dialog", size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg")}
        onOpenAutoFocus={(event) => {
          const active = document.activeElement
          trigger.current = active instanceof HTMLElement && active !== document.body ? active : null
          region.current = trigger.current?.closest<HTMLElement>(`[data-slot="table-container"]`) ?? null
          if (!focusField) return
          const field = (event.currentTarget as HTMLElement).querySelector<HTMLElement>("form input, form textarea, form button")
          if (!field) return
          event.preventDefault()
          field.focus()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          const target = [trigger.current, region.current, document.getElementById("konten")].find((el) => el?.isConnected)
          target?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle className="break-words">{title}</DialogTitle>
          {description ? (
            <DialogDescription asChild>
              <div>{description}</div>
            </DialogDescription>
          ) : (
            <DialogDescription className="sr-only">Rincian dan tindakan admin</DialogDescription>
          )}
        </DialogHeader>
        <DialogBody>{children}</DialogBody>
        {footer && <DialogFooter>{footer}</DialogFooter>}
      </DialogContent>
    </Dialog>
  )
}

/** Baris label-nilai di dialog rincian. */
export function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium break-words">{children}</dd>
    </div>
  )
}
