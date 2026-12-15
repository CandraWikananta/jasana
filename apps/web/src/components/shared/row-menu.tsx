"use client"

import { Ellipsis, type LucideIcon } from "lucide-react"
import Link from "next/link"
import { useRef } from "react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

type MenuItem = { label: string; icon: LucideIcon } & ({ run: () => void; href?: never } | { href: string; run?: never })

/**
 * Menu titik tiga untuk baris dengan lebih dari dua aksi (katalog admin D418, alamat D430). Aksi dijalankan di
 * onCloseAutoFocus, setelah menu benar-benar tertutup dan fokus kembali ke pemicunya: membuka Dialog langsung dari
 * item menu Radix bisa meninggalkan pointer-events: none di body, dan dialog kehilangan pemicu untuk tujuan fokus
 * saat ditutup. Item ber-`href` adalah tautan sungguhan, supaya bisa dibuka di tab baru.
 */
export function RowMenu({ id, label, items, busy = false }: { id?: string; label: string; items: MenuItem[]; busy?: boolean }) {
  const pending = useRef<(() => void) | null>(null)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/* aria-busy, bukan disabled: pemicu yang dinonaktifkan menjatuhkan fokus ke body. */}
        <Button id={id} variant="ghost" size="icon" aria-label={label} aria-busy={busy || undefined}>
          <Ellipsis aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        onCloseAutoFocus={() => {
          const run = pending.current
          pending.current = null
          run?.()
        }}
      >
        {items.map((item) =>
          item.href !== undefined ? (
            <DropdownMenuItem key={item.label} asChild>
              <Link href={item.href}>
                <item.icon aria-hidden />
                {item.label}
              </Link>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              key={item.label}
              disabled={busy}
              onSelect={() => {
                pending.current = item.run
              }}
            >
              <item.icon aria-hidden />
              {item.label}
            </DropdownMenuItem>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
