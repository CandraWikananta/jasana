"use client"

import { Bell } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { useUnreadNotificationCount } from "@/features/notifications/queries"
import { cn } from "@/lib/utils"

/** "9+" di atas sembilan, supaya lencana tetap muat di sudut ikon (usulan D372). */
export function unreadBadgeText(count: number): string | null {
  if (count <= 0) return null
  return count > 9 ? "9+" : String(count)
}

/** Lencana angka di sudut ikon, dipakai lonceng header dan item Notifikasi navigasi bawah. */
export function UnreadBadge({ count, className }: { count: number; className?: string }) {
  const text = unreadBadgeText(count)
  if (!text) return null
  return (
    <span
      aria-hidden
      className={cn(
        "absolute flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-bold text-destructive-foreground tabular-nums ring-2 ring-card",
        className,
      )}
    >
      {text}
    </span>
  )
}

export function unreadLabel(count: number): string {
  return count > 0 ? `Notifikasi, ${count} belum dibaca` : "Notifikasi"
}

/**
 * Lonceng header dengan angka belum dibaca (PRD Frontend 5.16, usulan D372). `href` mengikuti area tempat
 * lonceng tampil, supaya pengguna tidak berpindah layout saat membuka notifikasi. Tombol 44 px; ::before
 * memperluas area sentuh ke 48 px untuk area pekerja (PRD Frontend 5.7).
 */
export function NotificationBell({ href, active }: { href: string; active: boolean }) {
  const { data: unread = 0 } = useUnreadNotificationCount()
  return (
    <Button
      asChild
      variant="ghost"
      size="icon"
      className={cn("relative before:absolute before:-inset-0.5", active && "bg-brand-subtle text-brand-subtle-foreground hover:bg-brand-subtle")}
    >
      <Link href={href} aria-current={active ? "page" : undefined}>
        <Bell aria-hidden />
        <UnreadBadge count={unread} className="top-0.5 right-0.5" />
        <span className="sr-only">{unreadLabel(unread)}</span>
      </Link>
    </Button>
  )
}
