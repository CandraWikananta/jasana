"use client"

import { Star } from "lucide-react"
import { useId, useState } from "react"
import { cn } from "@/lib/utils"

/** Arti tiap nilai, selalu terlihat di samping bintang (DS 1.4c: bintang tidak berdiri sendiri). */
export const RATING_WORDS = ["Sangat buruk", "Buruk", "Cukup", "Bagus", "Sangat bagus"] as const

/**
 * Input rating 1 sampai 5 (usulan D294). Lima radio asli yang disembunyikan secara visual, jadi panah
 * kiri dan kanan, Tab, dan pembaca layar memakai perilaku bawaan browser. Labelnya bintang 32 px
 * dengan area sentuh 44 px. Warna bintang dari token --rating dan --rating-stroke.
 */
export function RatingInput({
  name,
  value,
  onChange,
  error,
  disabled,
  firstRef,
}: {
  name: string
  value: number | null
  onChange: (value: number) => void
  error?: string
  disabled?: boolean
  /** Radio pertama, untuk difokuskan dari luar (tombol "Beri ulasan" di bar aksi). */
  firstRef?: React.Ref<HTMLInputElement>
}) {
  const [hover, setHover] = useState<number | null>(null)
  const errorId = useId()
  const summaryId = useId()
  const shown = hover ?? value ?? 0

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? errorId : undefined} disabled={disabled}>
      <legend className="mb-2 text-sm font-medium">Rating</legend>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="-ml-1.5 flex" onMouseLeave={() => setHover(null)}>
          {RATING_WORDS.map((word, i) => {
            const n = i + 1
            return (
              <label
                key={n}
                onMouseEnter={() => setHover(n)}
                className={cn(
                  "flex size-11 cursor-pointer touch-manipulation items-center justify-center rounded-md transition-colors",
                  "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-card",
                  disabled && "cursor-not-allowed opacity-50",
                )}
              >
                <input
                  ref={n === 1 ? firstRef : undefined}
                  type="radio"
                  name={name}
                  value={n}
                  checked={value === n}
                  onChange={() => onChange(n)}
                  className="sr-only"
                />
                <span className="sr-only">{`${n} dari 5, ${word}`}</span>
                <Star
                  aria-hidden
                  className={cn(
                    "size-8 transition-colors duration-150",
                    n <= shown ? "fill-rating text-rating-stroke" : "text-border",
                  )}
                />
              </label>
            )
          })}
        </div>
        <p id={summaryId} aria-hidden className="text-sm font-semibold tabular-nums">
          {shown > 0 ? `${shown} dari 5, ${RATING_WORDS[shown - 1]}` : <span className="font-normal text-muted-foreground">Pilih rating</span>}
        </p>
      </div>
      {error && (
        <p id={errorId} className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}
