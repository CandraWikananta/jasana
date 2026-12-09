"use client"

import { unreadBadgeText } from "@/components/layout/notification-bell"
import { cn } from "@/lib/utils"

/**
 * Lencana angka sebaris di menu (DS 6.4, peraga /dev/ds): di item aktif latar --primary dengan teks putih, di
 * item tidak aktif pucat bobot 700. Di atas sembilan "9+" seperti lonceng (D372). Teks sr-only memberi konteks
 * supaya pembaca layar tidak hanya membacakan angka. Nol tidak dirender.
 */
export function CountBadge({ count, label, active }: { count: number; label: string; active: boolean }) {
  const text = unreadBadgeText(count)
  if (!text) return null
  return (
    <span
      className={cn(
        "flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums",
        active ? "bg-primary text-primary-foreground" : "bg-brand-subtle text-brand-subtle-foreground",
      )}
    >
      <span aria-hidden>{text}</span>
      <span className="sr-only">{`, ${count} ${label}`}</span>
    </span>
  )
}
