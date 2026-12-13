"use client"

import { useMutation } from "@tanstack/react-query"
import { MailCheck } from "lucide-react"
import Link from "next/link"
import { EmptyState } from "@/components/shared/empty-state"
import { Button } from "@/components/ui/button"
import { resendVerification } from "@/features/auth/api"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage, retryAfterMessage } from "@/lib/error-messages"

/**
 * "Verifikasi email dulu" (D62, PRD Frontend 4.3), dirender di /pesan sendiri supaya setelah
 * verifikasi pengguna tinggal memuat ulang halaman yang sama (usulan D279). Tombol kirim ulang hanya
 * kalau banner email (yang sudah punya tombol itu) tidak tampil, yaitu saat /auth/me masih bilang
 * terverifikasi tapi server menolak dengan 403 EMAIL_NOT_VERIFIED. Dipakai juga /usaha/daftar (W4a) dengan
 * kalimat dan tautan kembalinya sendiri.
 */
export function VerifyEmailFirst({
  email,
  withResend,
  backHref,
  purpose = "Pesanan baru bisa dibuat",
  backLabel = "Kembali ke jasa",
}: {
  email: string
  withResend: boolean
  backHref: string
  /** Awal kalimat: apa yang baru bisa dilakukan setelah email terverifikasi. */
  purpose?: string
  backLabel?: string
}) {
  const resend = useMutation({ mutationFn: resendVerification })
  const error = resend.error instanceof ApiError ? resend.error : null
  return (
    <EmptyState
      icon={MailCheck}
      titleAs="h1"
      className="py-16"
      title="Verifikasi email dulu"
      description={`${purpose} setelah emailmu terverifikasi. Buka link yang kami kirim ke ${email}, lalu muat ulang halaman ini.`}
      action={
        !withResend ? (
          <Button asChild variant="outline">
            <Link href={backHref}>{backLabel}</Link>
          </Button>
        ) : (
        <div className="flex flex-col items-center gap-2">
          <Button icon={ACTION_ICON.kirimEmail} loading={resend.isPending} disabled={resend.isSuccess} onClick={() => resend.mutate()}>
            {resend.isPending ? "Mengirim…" : "Kirim ulang email verifikasi"}
          </Button>
          <p role="status" className="text-sm text-muted-foreground">
            {resend.isSuccess
              ? `Email verifikasi dikirim ke ${email}.`
              : error && (retryAfterMessage(error.retryAfterSeconds) ?? getErrorMessage(error.code))}
          </p>
        </div>
        )
      }
    />
  )
}
