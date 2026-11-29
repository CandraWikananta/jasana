"use client"

import { ArrowUp, LoaderCircle } from "lucide-react"
import { useId } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { formatAngka } from "@/lib/format"

/** CHAT_MESSAGE_MAX_LENGTH di apps/api/src/config/constants.ts. Bawaan untuk Asisten. */
const MAX_LENGTH = 1000
const COUNTER_FROM = 800

/** Kotak tulis Asisten, juga dipakai pesan dalam order (usulan D289) lewat prop di bawah. */

export function Composer({
  value,
  onChange,
  onSend,
  sending,
  inputRef,
  maxLength = MAX_LENGTH,
  counterFrom = COUNTER_FROM,
  label = "Pesan untuk Asisten",
  placeholder = "Contoh: AC bocor, servis besok…",
  describedBy,
}: {
  value: string
  onChange: (value: string) => void
  onSend: (content: string) => void
  sending: boolean
  inputRef: React.RefObject<HTMLTextAreaElement | null>
  maxLength?: number
  counterFrom?: number
  label?: string
  placeholder?: string
  /** Id pesan error di luar komponen, misalnya 422 dari server. */
  describedBy?: string
}) {
  const counterId = useId()
  const content = value.trim()
  const showCounter = value.length >= counterFrom
  const describedByIds = [showCounter ? counterId : null, describedBy ?? null].filter(Boolean).join(" ") || undefined

  function submit() {
    if (!content || sending) return
    onSend(content)
    // Tombol kirim jadi nonaktif setelah ditekan; fokus tetap di kotak tulis, dan keyboard HP tetap terbuka.
    inputRef.current?.focus()
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <div className="flex items-end gap-2">
        <Textarea
          ref={inputRef}
          name="content"
          rows={1}
          value={value}
          maxLength={maxLength}
          autoComplete="off"
          enterKeyHint="send"
          aria-label={label}
          aria-describedby={describedByIds}
          placeholder={placeholder}
          // field-sizing: tumbuh mengikuti isi. Browser yang belum mendukung menampilkan satu baris yang bisa digulir.
          className="field-sizing-content max-h-40 min-h-11 resize-none overflow-y-auto overscroll-contain py-2.25"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            // Enter saat menyusun huruf (IME) bukan kirim.
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return
            event.preventDefault()
            submit()
          }}
        />
        <Button type="submit" size="icon" aria-label={sending ? "Mengirim…" : "Kirim"} aria-busy={sending || undefined} disabled={!content || sending}>
          {sending ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <ArrowUp aria-hidden />}
        </Button>
      </div>
      {showCounter && (
        <p id={counterId} className="text-xs font-medium text-muted-foreground tabular-nums">
          {formatAngka(value.length)} dari {formatAngka(maxLength)} karakter
        </p>
      )}
    </form>
  )
}
