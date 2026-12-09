"use client"

import { ChevronLeft, ChevronRight } from "lucide-react"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { useClampPage } from "@/lib/use-clamp-page"
import { cn } from "@/lib/utils"

// Bentuk ringkas shadcn pagination (PRD Frontend 7.4: tabel usaha dan admin). Ditulis tangan karena CLI
// ingin menimpa button.tsx milik DS. Nomor halaman lewat tautan supaya halaman tersimpan di URL (DS 10);
// tanpa daftar nomor, karena riwayat saldo dibaca berurutan dan "Halaman n dari m" sudah cukup.
// Pagination hanya dirender setelah total diketahui dan lebih dari nol, jadi halaman di atas jumlah halaman
// dikoreksi di sini untuk semua tabel sekaligus (usulan D391), termasuk saat tabel hanya punya satu halaman.
export function Pagination({ page, totalPages, href }: { page: number; totalPages: number; href: (page: number) => string }) {
  useClampPage(page, totalPages, href)
  if (totalPages <= 1) return null
  const prev = page > 1 ? page - 1 : null
  const next = page < totalPages ? page + 1 : null
  const item = (target: number | null, label: string, icon: React.ReactNode, iconFirst: boolean) => {
    const content = iconFirst ? <>{icon}{label}</> : <>{label}{icon}</>
    const className = cn(buttonVariants({ variant: "outline", size: "sm" }))
    return target === null ? (
      <span aria-disabled="true" className={cn(className, "pointer-events-none border-border text-disabled-foreground")}>
        {content}
      </span>
    ) : (
      <Link href={href(target)} scroll={false} className={className}>
        {content}
      </Link>
    )
  }
  return (
    <nav aria-label="Halaman" className="flex items-center justify-between gap-3">
      {item(prev, "Sebelumnya", <ChevronLeft aria-hidden />, true)}
      <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
        Halaman {page} dari {totalPages}
      </p>
      {item(next, "Berikutnya", <ChevronRight aria-hidden />, false)}
    </nav>
  )
}
