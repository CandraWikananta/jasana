"use client"

import { useQueryClient } from "@tanstack/react-query"
import { Check, CheckCheck, MessageSquare } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Composer } from "@/features/assistant/components/composer"
import { MessageBubble } from "@/features/assistant/components/message-bubble"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage, ORDER_MESSAGE_RATE_LIMITED_MESSAGE } from "@/lib/error-messages"
import { qk } from "@/lib/query-keys"
import { formatJam, formatTanggalJam, tanggalWita } from "@/lib/time"
import { cn } from "@/lib/utils"
import type { OrderDetail } from "@/types/api/order"
import type { Viewer } from "../order-actions"
import {
  getMessageComposer,
  mergeMessages,
  messageCounterFrom,
  ORDER_MESSAGE_DB_MAX_LENGTH,
  senderLabel,
  unreadFromOtherSide,
} from "../order-messages"
import { useMarkMessagesRead, useOrderMessages, useSendMessage } from "../queries"
import { usePublicSettings } from "@/features/settings/queries"

/**
 * OrderMessagesPanel DS 6.2 (Matriks 3.2, usulan D289). Mengalir di halaman tanpa area gulir sendiri:
 * terlama di atas, terbaru dan kotak tulis di bawah. Pesan baru datang lewat invalidasi `order:message`
 * (socket-events.ts). Efek di sini mati saat halaman disembunyikan Cache Components, jadi penanda dibaca
 * hanya dikirim selama tab Pesan benar-benar dilihat.
 */
export function OrderMessagesPanel({
  order,
  viewer,
  meId,
  now,
  visible,
}: {
  order: OrderDetail
  viewer: Viewer
  meId: string
  now: Date
  /** Tab Pesan sedang dibuka. */
  visible: boolean
}) {
  const client = useQueryClient()
  const query = useOrderMessages(order.id)
  const send = useSendMessage(order.id)
  const markRead = useMarkMessagesRead(order.id)
  const [draft, setDraft] = useState("")
  const [failure, setFailure] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState("")
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const failureId = useId()

  const messages = mergeMessages(query.data?.pages.map((p) => p.data) ?? [])
  const unread = unreadFromOtherSide(messages, viewer, meId)
  const composer = getMessageComposer(order, viewer, now)
  const maxLength = usePublicSettings().data?.order_message_max_length ?? ORDER_MESSAGE_DB_MAX_LENGTH
  const newest = messages.at(-1)

  // Tandai dibaca selama tab terlihat. Yang dikirim hanya saat ada pesan lawan yang belum dibaca.
  const unreadKey = unread.at(-1)?.id
  const { mutate: markAsRead, isPending: marking } = markRead
  useEffect(() => {
    if (visible && unreadKey && !marking) markAsRead()
  }, [visible, unreadKey, marking, markAsRead])

  // Umumkan pesan masuk yang baru, bukan isi awal atau pesan lama dari "Muat pesan sebelumnya".
  const lastSeen = useRef<string | null>(null)
  useEffect(() => {
    if (!newest) return
    const previous = lastSeen.current
    lastSeen.current = newest.id
    if (previous !== null && previous !== newest.id && newest.sender_user_id !== meId) {
      setAnnouncement(`Pesan baru dari ${senderLabel(newest, order, meId)}`)
    }
  }, [newest, order, meId])

  function submit(content: string) {
    setFailure(null)
    send.mutate(content, {
      onSuccess: () => setDraft(""),
      onError: (err) => {
        // Draf tetap di kotak tulis supaya bisa dikirim ulang.
        if (!(err instanceof ApiError)) return setFailure(getErrorMessage(null))
        if (err.status === 429) return setFailure(ORDER_MESSAGE_RATE_LIMITED_MESSAGE)
        if (err.code === "MESSAGE_WINDOW_CLOSED") void client.invalidateQueries({ queryKey: qk.orders.detail(order.id) })
        const field = err.status === 422 ? err.details.find((d) => d.path === "content")?.message : undefined
        setFailure(field ?? getErrorMessage(err.code))
      },
    })
  }

  return (
    <section aria-label="Pesan" className="flex flex-col gap-4">
      <p role="status" className="sr-only">
        {announcement}
      </p>

      {query.isPending ? (
        <MessagesSkeleton />
      ) : query.isError && messages.length === 0 ? (
        <ErrorState message={getErrorMessage(query.error instanceof ApiError ? query.error.code : null)} onRetry={() => void query.refetch()} />
      ) : messages.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="Belum ada pesan"
          description={viewer.isClient ? "Tulis pesan untuk penyedia tentang pesanan ini." : "Belum ada pesan untuk pesanan ini."}
          className="py-6"
        />
      ) : (
        <div className="flex flex-col gap-4">
          {query.hasNextPage && (
            <Button icon={ACTION_ICON.muatSebelumnya}
              variant="ghost"
              className="self-center"
              loading={query.isFetchingNextPage}
              onClick={async () => {
                // Tombol hilang setelah halaman terakhir; fokus dipindah ke daftar supaya tidak jatuh ke body.
                const next = await query.fetchNextPage()
                if (!next.hasNextPage) listRef.current?.focus()
              }}
            >
              {query.isFetchingNextPage ? "Memuat…" : "Muat pesan sebelumnya"}
            </Button>
          )}
          <ol ref={listRef} tabIndex={-1} aria-label="Daftar pesan" className="flex flex-col gap-4">
            {messages.map((message) => {
              const own = message.sender_user_id === meId
              const label = senderLabel(message, order, meId)
              const sameDay = tanggalWita(new Date(message.created_at)) === tanggalWita(now)
              return (
                <li key={message.id} className={cn("flex flex-col gap-1", own ? "items-end" : "items-start")}>
                  <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">{label}</span>
                    <time dateTime={message.created_at}>{sameDay ? formatJam(message.created_at) : formatTanggalJam(message.created_at)}</time>
                  </p>
                  <MessageBubble own={own} srLabel="">
                    {message.content}
                  </MessageBubble>
                  {own && (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      {message.read_at ? <CheckCheck aria-hidden className="size-3.5 text-brand" /> : <Check aria-hidden className="size-3.5" />}
                      {message.read_at ? "Dibaca" : "Terkirim"}
                    </p>
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      )}

      {composer.canSend ? (
        <div className="flex flex-col gap-2">
          <Composer
            value={draft}
            onChange={(value) => {
              setDraft(value)
              if (failure) setFailure(null)
            }}
            onSend={submit}
            sending={send.isPending}
            inputRef={inputRef}
            maxLength={maxLength}
            counterFrom={messageCounterFrom(maxLength)}
            label="Tulis pesan"
            placeholder="Tulis pesan…"
            describedBy={failure ? failureId : undefined}
          />
          {failure && (
            <p id={failureId} role="alert" className="text-sm font-medium text-destructive">
              {failure}
            </p>
          )}
        </div>
      ) : (
        <p className="rounded-lg border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">{composer.reason}</p>
      )}
    </section>
  )
}

function MessagesSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Memuat pesan">
      <Skeleton className="h-14 w-3/5 self-start rounded-lg" />
      <Skeleton className="h-10 w-2/5 self-end rounded-lg" />
      <Skeleton className="h-14 w-1/2 self-start rounded-lg" />
    </div>
  )
}
