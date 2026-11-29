"use client"

import { Clock } from "lucide-react"
import { useEffect, useState } from "react"
import { formatSisa } from "@/lib/format"
import { formatTanggalJam } from "@/lib/time"
import { cn } from "@/lib/utils"

const AMBANG: Record<number, string> = { 300: "Sisa 5 menit", 60: "Sisa 1 menit" }

/**
 * Hitung mundur DS 6.2 dari timestamp server (Matriks 3.1 aturan 1), bukan dari saat halaman dibuka.
 * Angka yang berdetak `aria-hidden`; pembaca layar mendapat batas waktu statis dalam WITA, ditambah
 * teks ambang 5 menit, 1 menit, dan habis (DS 11) yang diumumkan live region pembungkusnya (banner
 * status). Warna label dan ikon mengikuti teks di sekitarnya, supaya menyatu dengan nada banner.
 *
 * Hanya dirender di client (area login di bawah AreaGate), jadi `Date.now()` awal aman dari hydration
 * mismatch. Interval hidup di efek, sehingga berhenti saat halaman disembunyikan Cache Components.
 */
export function Countdown({
  until,
  label,
  expiredText = "Menunggu sistem memperbarui status",
  className,
}: {
  until: string
  label: string
  expiredText?: string
  className?: string
}) {
  const end = new Date(until).getTime()
  const [now, setNow] = useState(() => Date.now())
  const left = Math.max(0, Math.ceil((end - now) / 1000))
  const habis = left === 0

  useEffect(() => {
    if (habis) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [habis])

  return (
    <span className={cn("inline-flex flex-wrap items-center gap-x-1.5 text-sm", className)}>
      <Clock aria-hidden className="size-4 shrink-0" />
      <span aria-hidden>{habis ? expiredText : label}</span>
      {!habis && (
        <span aria-hidden className={cn("font-semibold tabular-nums", left < 300 ? "text-destructive" : "text-foreground")}>
          {formatSisa(left)}
        </span>
      )}
      <span className="sr-only">
        {habis ? expiredText : `${label} sampai ${formatTanggalJam(until)}`}
      </span>
      <span className="sr-only">{habis ? "" : (AMBANG[left] ?? "")}</span>
    </span>
  )
}
