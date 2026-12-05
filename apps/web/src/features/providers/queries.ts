"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useCallback } from "react"
import { qk } from "@/lib/query-keys"
import { getMyProvider } from "./api"

/**
 * Pendaftaran dan profil usaha milik penampil. null = belum pernah mendaftar. Dibaca ulang saat tab
 * kembali difokus, supaya putusan admin terlihat tanpa memuat ulang halaman.
 */
export function useMyProvider(options?: { enabled?: boolean }) {
  return useQuery({ queryKey: qk.providerMe, queryFn: getMyProvider, enabled: options?.enabled })
}

/**
 * Setelah apply, unggah dokumen, atau perubahan profil: GET /providers/me dan /auth/me sama-sama basi.
 * /auth/me membawa status usaha yang menentukan area usaha dan penjaganya (D220).
 */
export function useRefreshProvider() {
  const client = useQueryClient()
  return useCallback(
    () => Promise.all([client.invalidateQueries({ queryKey: qk.providerMe }), client.invalidateQueries({ queryKey: qk.me })]),
    [client],
  )
}
