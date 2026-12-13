"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { EyeOff } from "lucide-react"
import { useId, useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"
import { RatingInput } from "@/components/shared/rating-input"
import { RatingStars } from "@/components/shared/rating-stars"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { FormAlert } from "@/features/auth/components/form-alert"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-error"
import { getErrorMessage, UNKNOWN_ERROR_MESSAGE } from "@/lib/error-messages"
import { formatAngka } from "@/lib/format"
import { formatTanggal } from "@/lib/time"
import type { OrderReview } from "@/types/api/order"
import { useCreateReview, useReplyReview } from "../queries"

/** Cermin REVIEW_TEXT_MAX_LENGTH backend (reviews.schema.ts), konstanta bukan setting. */
const COMMENT_MAX = 1000
const COUNTER_FROM = 800

const schema = z.object({
  rating: z
    .number()
    .int()
    .min(1)
    .max(5)
    .nullable()
    // superRefine, bukan refine: refine dengan predikat mempersempit tipe keluaran dan memecah tipe resolver.
    .superRefine((v, ctx) => {
      if (v === null) ctx.addIssue({ code: "custom", message: "Pilih rating dulu" })
    }),
  comment: z.string().max(COMMENT_MAX, `Komentar paling panjang ${formatAngka(COMMENT_MAX)} karakter`),
})
type Values = z.infer<typeof schema>

export const REVIEW_CARD_ID = "kartu-ulasan"

/**
 * Kartu "Beri ulasan" (usulan D294): tampil sendiri selama getOrderActions menawarkan `review`, dan
 * tombol di bar aksi menggulir ke sini lalu memfokuskan bintang pertama. Kegagalan karena kondisi
 * berubah (REVIEW_*) diserahkan ke `onError` halaman: toast lalu refetch (Matriks 6).
 */
export function ReviewForm({
  orderId,
  firstRef,
  onSent,
  onError,
}: {
  orderId: string
  firstRef: React.Ref<HTMLInputElement>
  onSent: (review: OrderReview) => void
  onError: (err: unknown) => string | void
}) {
  const create = useCreateReview(orderId)
  const [failure, setFailure] = useState<string | null>(null)
  const commentId = useId()
  const counterId = useId()
  const errorId = useId()
  const { control, register, handleSubmit, formState } = useForm<Values>({
    defaultValues: { rating: null, comment: "" },
    resolver: zodResolver(schema),
  })
  const comment = useWatch({ control, name: "comment" })

  const submit = handleSubmit(async (values) => {
    setFailure(null)
    try {
      const text = values.comment.trim()
      const review = await create.mutateAsync({ rating: values.rating!, ...(text ? { comment: text } : {}) })
      toast.success("Ulasan terkirim")
      onSent(review)
    } catch (err) {
      const message = onError(err)
      if (message) setFailure(message)
    }
  })

  return (
    <section id={REVIEW_CARD_ID} aria-labelledby="judul-ulasan" className="flex scroll-mt-24 flex-col gap-4 rounded-lg border border-border bg-card p-4 md:p-5">
      <div className="flex flex-col gap-1">
        <h2 id="judul-ulasan" className="text-h3 font-semibold">
          Beri ulasan
        </h2>
        <p className="text-sm text-muted-foreground">Ceritakan pengalamanmu supaya pelanggan lain terbantu.</p>
      </div>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {failure && <FormAlert tone="destructive">{failure}</FormAlert>}
        <Controller
          control={control}
          name="rating"
          render={({ field, fieldState }) => (
            <RatingInput
              name="rating"
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
              disabled={create.isPending}
              firstRef={firstRef}
            />
          )}
        />
        <div className="flex flex-col gap-2">
          <Label htmlFor={commentId}>
            Komentar <span className="font-normal text-muted-foreground">(opsional)</span>
          </Label>
          <Textarea
            id={commentId}
            rows={4}
            autoComplete="off"
            maxLength={COMMENT_MAX}
            disabled={create.isPending}
            aria-invalid={formState.errors.comment ? true : undefined}
            aria-describedby={[comment.length >= COUNTER_FROM ? counterId : null, formState.errors.comment ? errorId : null].filter(Boolean).join(" ") || undefined}
            {...register("comment")}
          />
          {comment.length >= COUNTER_FROM && (
            <p id={counterId} className="text-xs text-muted-foreground tabular-nums">
              {formatAngka(comment.length)}/{formatAngka(COMMENT_MAX)}
            </p>
          )}
          {formState.errors.comment && (
            <p id={errorId} className="text-sm font-medium text-destructive">
              {formState.errors.comment.message}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">Ulasan tidak bisa diubah setelah dikirim.</p>
          <Button icon={ACTION_ICON.kirim} type="submit" loading={create.isPending} className="sm:self-end">
            {create.isPending ? "Mengirim…" : "Kirim ulasan"}
          </Button>
        </div>
      </form>
    </section>
  )
}

/**
 * Ulasan sendiri dan balasan penyedia (usulan D293). Semua isi pengguna dirender sebagai teks. Ulasan yang
 * disembunyikan admin tetap terbaca peserta order, dengan penanda (H183).
 */
export function OwnReviewCard({ review }: { review: OrderReview }) {
  return (
    <section aria-labelledby="judul-ulasanmu" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 md:p-5">
      <ReviewHeading id="judul-ulasanmu" title="Ulasanmu" createdAt={review.created_at} />
      <ReviewBody review={review} replyLabel="Balasan penyedia" />
    </section>
  )
}

/**
 * Ulasan pelanggan di detail pesanan usaha (usulan D400, H236): pemilik membaca ulasannya dan membalas sekali
 * lewat POST /providers/me/reviews/:id/reply. Tautan notifikasi "Ulasan baru" sudah membuka halaman ini.
 */
export function CustomerReviewCard({ orderId, review }: { orderId: string; review: OrderReview }) {
  return (
    <section aria-labelledby="judul-ulasan-pelanggan" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 md:p-5">
      <ReviewHeading id="judul-ulasan-pelanggan" title="Ulasan pelanggan" createdAt={review.created_at} />
      <ReviewBody review={review} replyLabel="Balasanmu" />
      {!review.provider_reply && <ReplyForm orderId={orderId} reviewId={review.id} />}
    </section>
  )
}

function ReviewHeading({ id, title, createdAt }: { id: string; title: string; createdAt: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h2 id={id} className="text-h3 font-semibold">
        {title}
      </h2>
      <span className="text-sm text-muted-foreground">{formatTanggal(createdAt)}</span>
    </div>
  )
}

function ReviewBody({ review, replyLabel }: { review: OrderReview; replyLabel: string }) {
  return (
    <>
      {review.is_visible === false && (
        <p className="flex items-start gap-2 rounded-md bg-muted p-3 text-sm">
          <EyeOff aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          Ulasan ini disembunyikan admin dan tidak tampil di halaman jasa.
        </p>
      )}
      <RatingStars rating={review.rating} />
      {review.comment ? (
        <p className="text-base break-words whitespace-pre-line">{review.comment}</p>
      ) : (
        <p className="text-sm text-muted-foreground">Tanpa komentar.</p>
      )}
      {review.provider_reply && (
        <div className="flex flex-col gap-1 rounded-md bg-muted p-3">
          <p className="text-sm font-semibold">
            {replyLabel}
            {review.provider_replied_at && <span className="font-normal text-muted-foreground">{` · ${formatTanggal(review.provider_replied_at)}`}</span>}
          </p>
          <p className="text-sm break-words whitespace-pre-line">{review.provider_reply}</p>
        </div>
      )}
    </>
  )
}

const replySchema = z.object({
  reply: z
    .string()
    .trim()
    .min(1, "Tulis balasanmu dulu")
    .max(COMMENT_MAX, `Balasan paling panjang ${formatAngka(COMMENT_MAX)} karakter`),
})
type ReplyValues = z.infer<typeof replySchema>

/** Balasan sekali (replyReviewSchema backend: 1 sampai 1000 karakter). Tidak bisa diubah setelah dikirim. */
function ReplyForm({ orderId, reviewId }: { orderId: string; reviewId: string }) {
  const reply = useReplyReview(orderId)
  const [failure, setFailure] = useState<string | null>(null)
  const fieldId = useId()
  const counterId = useId()
  const errorId = useId()
  const { control, register, handleSubmit, setError, formState } = useForm<ReplyValues>({
    defaultValues: { reply: "" },
    resolver: zodResolver(replySchema),
  })
  const text = useWatch({ control, name: "reply" })

  const submit = handleSubmit(async (values) => {
    setFailure(null)
    try {
      await reply.mutateAsync({ reviewId, reply: values.reply })
      toast.success("Balasan terkirim")
    } catch (err) {
      if (err instanceof ApiError && err.code === "VALIDATION_ERROR") {
        setError("reply", { message: "Periksa lagi balasanmu" }, { shouldFocus: true })
        return
      }
      // REVIEW_ALREADY_REPLIED: sudah dibalas dari tab lain; detail diambil ulang dan formulir hilang sendiri.
      setFailure(err instanceof ApiError ? getErrorMessage(err.code) : UNKNOWN_ERROR_MESSAGE)
    }
  })

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 border-t border-border pt-4">
      {failure && <FormAlert tone="destructive">{failure}</FormAlert>}
      <div className="flex flex-col gap-2">
        <Label htmlFor={fieldId}>Balas ulasan</Label>
        <Textarea
          id={fieldId}
          rows={3}
          autoComplete="off"
          maxLength={COMMENT_MAX}
          disabled={reply.isPending}
          aria-invalid={formState.errors.reply ? true : undefined}
          aria-describedby={[text.length >= COUNTER_FROM ? counterId : null, formState.errors.reply ? errorId : null].filter(Boolean).join(" ") || undefined}
          {...register("reply")}
        />
        {text.length >= COUNTER_FROM && (
          <p id={counterId} className="text-xs text-muted-foreground tabular-nums">
            {formatAngka(text.length)}/{formatAngka(COMMENT_MAX)}
          </p>
        )}
        {formState.errors.reply && (
          <p id={errorId} className="text-sm font-medium text-destructive">
            {formState.errors.reply.message}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">Balasan tampil di halaman jasa dan tidak bisa diubah.</p>
        <Button icon={ACTION_ICON.kirim} type="submit" variant="outline" loading={reply.isPending} className="sm:self-end">
          {reply.isPending ? "Mengirim…" : "Kirim balasan"}
        </Button>
      </div>
    </form>
  )
}
