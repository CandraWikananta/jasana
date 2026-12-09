"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"

/**
 * Halaman tujuan kalau `?halaman=` melewati jumlah halaman (usulan D391, H199), selain itu null. Jumlah halaman
 * paling sedikit 1, jadi daftar yang sudah kosong (total 0) kembali ke halaman pertama.
 */
export function clampPage(page: number, totalPages: number): number | null {
  const last = Math.max(1, totalPages)
  return page > last ? last : null
}

/**
 * Mengganti URL ke halaman terakhir lewat `router.replace` saat halaman di URL melewati jumlah halaman, misalnya
 * tautan lama yang dibagikan atau butir yang berkurang di tab lain. `totalPages` null selama jumlahnya belum
 * diketahui (data belum termuat), supaya tidak mengalihkan terlalu dini.
 */
export function useClampPage(page: number, totalPages: number | null, href: (page: number) => string) {
  const router = useRouter()
  const target = totalPages === null ? null : clampPage(page, totalPages)
  const targetHref = target === null ? null : href(target)
  useEffect(() => {
    if (targetHref) router.replace(targetHref, { scroll: false })
  }, [targetHref, router])
}
