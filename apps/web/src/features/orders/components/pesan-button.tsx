"use client"

import Link from "next/link"
import { Button } from "@/components/ui/button"
import { useMe } from "@/features/auth/queries"
import { ACTION_ICON } from "@/lib/action-icons"
import { loginHref } from "@/lib/safe-next"
import { useSessionStatus } from "@/lib/use-session-status"
import type { Me } from "@/types/api/auth"

/** D106 no. 1: pemilik dan pekerja aktif usaha itu tidak bisa memesan jasanya sendiri. */
export function isOwnListing(me: Me | undefined, providerId: string): boolean {
  return me?.provider?.id === providerId || me?.worker?.provider_profile_id === providerId
}

/**
 * Tombol Pesan PRD Frontend 5.2. Email belum terverifikasi tetap ke /pesan, yang menampilkan
 * "Verifikasi email dulu" (usulan D279). Selama sesi belum diketahui tetap tautan biasa, jadi
 * render server dan browser sama dan tidak ada geseran; tamu juga dialihkan proxy.ts.
 */
export function PesanButton({
  listingId,
  providerId,
  children = "Pesan",
  ...buttonProps
}: {
  listingId: string
  providerId: string
  children?: React.ReactNode
} & Pick<React.ComponentProps<typeof Button>, "variant" | "size" | "className">) {
  const status = useSessionStatus()
  const { data: me } = useMe()
  const target = `/pesan/${listingId}`

  if (isOwnListing(me, providerId)) {
    return (
      <Button {...buttonProps} disabled>
        Ini jasa usahamu sendiri
      </Button>
    )
  }
  return (
    <Button asChild {...buttonProps}>
      <Link href={status === "guest" ? loginHref(target) : target} prefetch={false}>
        <ACTION_ICON.pesan aria-hidden />
        {children}
      </Link>
    </Button>
  )
}
