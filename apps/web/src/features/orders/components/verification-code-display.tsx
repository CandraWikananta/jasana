"use client"

import { LockKeyhole, ShieldAlert, TimerOff } from "lucide-react"
import { Countdown } from "@/components/shared/countdown"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ACTION_ICON } from "@/lib/action-icons"
import { formatJam } from "@/lib/time"
import type { VerificationCodeDto } from "@/types/api/order"

/**
 * VerificationCodeDisplay DS 6.2 (Matriks 2.7, usulan D288), hanya untuk client. Kartu di bawah banner,
 * bentuk sama dengan Rincian. Tombol "Minta kode baru" tetap di OrderActionBar (getOrderActions).
 * `now` dari useOrderNow, yang bangun tepat di `verification_expires_at` dan `verification_locked_until`.
 */
export function VerificationCodeDisplay({
  verification,
  loading,
  failed,
  onRetry,
  now,
}: {
  verification: VerificationCodeDto | undefined
  loading: boolean
  failed: boolean
  onRetry: () => void
  now: Date
}) {
  const expired = verification !== undefined && now.getTime() >= new Date(verification.expires_at).getTime()
  const lockedUntil = verification?.locked_until ?? null
  const locked = lockedUntil !== null && now.getTime() < new Date(lockedUntil).getTime()

  return (
    <section aria-labelledby="judul-kode" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 md:p-5">
      <h2 id="judul-kode" className="text-h3 font-semibold">
        Kode verifikasi
      </h2>

      {loading && !verification ? (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Memuat kode verifikasi">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-5 w-40" />
        </div>
      ) : !verification ? (
        failed && (
          <div role="alert" className="flex flex-col items-start gap-3 text-sm">
            <p className="text-muted-foreground">Kode verifikasi gagal dimuat.</p>
            <Button icon={ACTION_ICON.ulangi} variant="outline" onClick={onRetry}>
              Coba lagi
            </Button>
          </div>
        )
      ) : expired ? (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <TimerOff aria-hidden className="mt-0.5 size-4 shrink-0" />
          Kode sudah kedaluwarsa. Minta kode baru untuk melanjutkan.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {/* Angka dibacakan satu per satu, bukan "seratus dua puluh tiga ribu…". */}
          <p translate="no" className="font-bold text-code-xl tracking-widest tabular-nums">
            <span aria-hidden>{verification.code}</span>
            <span className="sr-only">{verification.code.split("").join(" ")}</span>
          </p>
          <Countdown until={verification.expires_at} label="Kode berlaku" expiredText="Kode sudah kedaluwarsa" />
          <p className="flex items-start gap-2 text-sm font-medium">
            <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
            Berikan kode ini hanya kalau pekerjaan sudah selesai dan sesuai.
          </p>
        </div>
      )}

      {verification && locked && (
        <div className="flex flex-col gap-2 border-t border-border pt-4 text-sm">
          <p className="flex items-start gap-2 font-medium">
            <LockKeyhole aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            {`Terlalu banyak percobaan kode yang salah. Penanggung jawab bisa mencoba lagi mulai pukul ${formatJam(lockedUntil!)}.`}
          </p>
          <Countdown until={lockedUntil!} label="Sisa waktu tunggu" expiredText="Waktu tunggu selesai" className="text-muted-foreground" />
        </div>
      )}
    </section>
  )
}
