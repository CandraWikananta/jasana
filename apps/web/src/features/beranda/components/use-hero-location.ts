"use client"

import { useState } from "react"
import { geoFailureKind, getCurrentPoint, SEARCH_POSITION, type Point } from "@/lib/geo"

export type HeroLocationStatus = "idle" | "locating" | "located" | "ditolak" | "gagal"

/**
 * "Pakai lokasiku" di beranda (usulan D409): GPS sekali baca seperti "Dekat lokasimu" di /cari. Titiknya hanya
 * di state halaman ini sampai pencarian dikirim; tidak disimpan ke akun, storage, maupun cookie. Alamat utama
 * pengguna yang sudah masuk belum ditawarkan (H257).
 */
export function useHeroLocation() {
  const [status, setStatus] = useState<HeroLocationStatus>("idle")
  const [point, setPoint] = useState<Point | null>(null)

  async function locate() {
    setStatus("locating")
    try {
      const { lat, lng } = await getCurrentPoint(SEARCH_POSITION)
      setPoint({ lat, lng })
      setStatus("located")
    } catch (err) {
      setPoint(null)
      setStatus(geoFailureKind(err))
    }
  }

  function clear() {
    setPoint(null)
    setStatus("idle")
  }

  return { status, point, locate, clear }
}

/** Pesan kegagalan (DS 9.1: tidak menyalahkan, menyebut yang bisa dilakukan). Pencarian tetap jalan tanpa lokasi. */
export const LOCATION_MESSAGE: Partial<Record<HeroLocationStatus, string>> = {
  ditolak: "Izin lokasi ditolak. Izinkan akses lokasi di pengaturan browser, atau cari tanpa lokasi.",
  gagal: "Lokasimu belum terbaca. Coba lagi, atau cari tanpa lokasi.",
}
