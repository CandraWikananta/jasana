"use client"

import { cn } from "@/lib/utils"
import { stepCaption, stepState, type StepItem } from "./stepper-state"

export type { StepItem } from "./stepper-state"

/**
 * Indikator langkah (usulan D433, R5): lingkaran bernomor dengan label di sampingnya, dihubungkan garis, mengikuti
 * wireframe W09. Langkah selesai dan aktif terisi warna aksi (--primary), langkah berikutnya hanya garis tepi.
 * Tetap nomor, bukan centang. Menggantikan aturan stepper DS 6.4 (--brand-subtle dan Check).
 *
 * Label disembunyikan selama wadah @container stepper lebih sempit dari `labelsFrom`; gantinya satu keterangan
 * "Langkah 2 dari 4: Dokumen" di bawahnya, yang juga dibaca pembaca layar. Saat semua label tampil keterangan itu
 * menjadi sr-only. Langkah yang boleh dipilih menjadi tombol dengan area sentuh 44 px.
 */
export function Stepper({
  steps,
  current,
  isDone,
  canSelect,
  onSelect,
  marked,
  markLabel = "ada perubahan belum disimpan",
  label,
  labelsFrom = "xl",
  className,
}: {
  steps: readonly StepItem[]
  /** Indeks langkah aktif. */
  current: number
  /** Langkah yang sudah lengkap. Bawaan: semua langkah sebelum yang aktif (alur lurus). */
  isDone?: (index: number) => boolean
  canSelect?: (index: number) => boolean
  onSelect?: (index: number) => void
  /** Langkah yang diberi penanda titik, misalnya punya perubahan belum disimpan. */
  marked?: (index: number) => boolean
  markLabel?: string
  /** Nama navigasi untuk pembaca layar, misalnya "Langkah pendaftaran". */
  label: string
  /** Lebar wadah mulai semua label tampil: xl 576 px (4 langkah), 3xl 768 px (5 langkah). */
  labelsFrom?: "xl" | "3xl"
  className?: string
}) {
  const done = isDone ?? ((index: number) => index < current)
  const wide = LABELS_FROM[labelsFrom]
  const activeMarked = marked?.(current) ?? false

  return (
    <nav aria-label={label} className={cn("@container w-full", className)}>
      <ol className="flex items-center">
        {steps.map((step, index) => {
          const state = stepState(index, current, done(index))
          const filled = state !== "upcoming"
          const selectable = Boolean(onSelect) && index !== current && (canSelect?.(index) ?? false)
          const isMarked = marked?.(index) ?? false
          const name = `Langkah ${index + 1}, ${step.label}${state === "done" ? ", selesai" : state === "active" ? ", sedang dibuka" : ""}${isMarked ? `, ${markLabel}` : ""}`
          const node = (
            <>
              <span
                aria-hidden
                className={cn(
                  "relative flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums transition-colors duration-150",
                  filled ? "bg-primary text-primary-foreground" : "border border-border-strong bg-card text-muted-foreground",
                )}
              >
                {index + 1}
                {isMarked && <span className="absolute -top-0.5 -right-0.5 size-3 rounded-full bg-warning ring-2 ring-card" />}
              </span>
              <span
                aria-hidden
                className={cn("hidden text-sm whitespace-nowrap", wide.label, state === "active" ? "font-semibold text-foreground" : "text-muted-foreground")}
              >
                {step.label}
              </span>
            </>
          )
          return (
            <li
              key={step.id}
              aria-current={state === "active" ? "step" : undefined}
              className={cn("flex items-center", index < steps.length - 1 && "flex-1")}
            >
              {selectable ? (
                <button
                  type="button"
                  aria-label={name}
                  onClick={() => onSelect!(index)}
                  className="-mx-1.5 flex min-h-11 min-w-11 cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-md px-1.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {node}
                </button>
              ) : (
                <span className="flex min-h-11 items-center gap-2">
                  {node}
                  <span className="sr-only">{name}</span>
                </span>
              )}
              {index < steps.length - 1 && (
                <span aria-hidden className={cn("mx-2 h-px min-w-3 flex-1", state === "done" ? "bg-primary" : "bg-border-strong")} />
              )}
            </li>
          )
        })}
      </ol>
      <p className={cn("mt-1 text-sm text-muted-foreground", wide.caption)}>
        {stepCaption(steps, current)}
        {activeMarked && <span className="text-warning-title">{` · ${markLabel}`}</span>}
      </p>
    </nav>
  )
}

// Kelas utuh, supaya terbaca pemindai Tailwind.
const LABELS_FROM = {
  xl: { label: "@xl:inline", caption: "@xl:sr-only" },
  "3xl": { label: "@3xl:inline", caption: "@3xl:sr-only" },
} as const
