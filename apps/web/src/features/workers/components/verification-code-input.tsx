"use client"

import { REGEXP_ONLY_DIGITS } from "input-otp"
import { useId } from "react"
import { Countdown } from "@/components/shared/countdown"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"

const SLOTS = [0, 1, 2, 3, 4, 5] as const

/**
 * VerificationCodeInput DS 6.2 (usulan D329). Hanya input dan status percobaan: tombol Verifikasi tetap dari
 * OrderActionBar (aturan web 3), yang membaca nilai di sini. Enter menjalankan aksi yang sama. Tidak ada kirim
 * otomatis di digit keenam, supaya salah ketik tidak menghabiskan percobaan. Kode didikte pelanggan secara
 * langsung, jadi bisa diketik maupun ditempel; tempelan disaring tinggal digit.
 */
export function VerificationCodeInput({
  value,
  onChange,
  onSubmit,
  error,
  lockedUntil,
  attemptsLeft,
}: {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  error: string | null
  /** `verification_locked_until` yang masih berlaku, atau null. */
  lockedUntil: string | null
  /** `verification_attempts_left` dari server (usulan D385), supaya sisa kesempatan terlihat sebelum salah pertama. */
  attemptsLeft: number | null
}) {
  const labelId = useId()
  const hintId = useId()
  const errorId = useId()
  const locked = lockedUntil !== null

  return (
    <section aria-labelledby={labelId} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <h2 id={labelId} className="text-h3 font-semibold">
        Kode verifikasi dari pelanggan
      </h2>
      <p id={hintId} className="text-sm text-muted-foreground">
        Minta pelanggan membacakan 6 digit kode di halaman pesanannya, lalu tekan Verifikasi.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSubmit()
        }}
      >
        <InputOTP
          maxLength={6}
          value={value}
          onChange={onChange}
          pattern={REGEXP_ONLY_DIGITS}
          pasteTransformer={(text) => text.replace(/\D/g, "").slice(0, 6)}
          inputMode="numeric"
          autoComplete="one-time-code"
          disabled={locked}
          aria-labelledby={labelId}
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
          aria-invalid={error ? true : undefined}
        >
          <InputOTPGroup>
            {SLOTS.map((i) => (
              <InputOTPSlot key={i} index={i} aria-invalid={error ? true : undefined} />
            ))}
          </InputOTPGroup>
        </InputOTP>
      </form>
      {error && (
        <p id={errorId} role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      {/* Setelah salah, pesan galat sudah memuat sisanya; selama terkunci yang tampil hitung mundur. */}
      {!error && !locked && attemptsLeft !== null && attemptsLeft > 0 && (
        <p className="text-sm text-muted-foreground">Sisa {attemptsLeft} percobaan.</p>
      )}
      {locked && <Countdown until={lockedUntil} label="Bisa dicoba lagi dalam" />}
    </section>
  )
}
