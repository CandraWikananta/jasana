// Foto jasa (D80, usulan D356, D364) tanpa React, supaya bisa diuji.

import { ApiError } from "@/lib/api-error"

/** Jenis yang diterima bucket `listing-photos` (D80). SVG sengaja tidak, karena bisa memuat skrip. */
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const
export const PHOTO_ACCEPT = PHOTO_TYPES.join(",")
export type PhotoType = (typeof PHOTO_TYPES)[number]

export const isPhotoType = (type: string): type is PhotoType => (PHOTO_TYPES as readonly string[]).includes(type)

/** Batas ukuran konfigurasi bucket (D80), bukan `platform_settings`; basis 1.024 seperti Storage. */
export const PHOTO_MAX_MB = 5
const PHOTO_MAX_BYTES = PHOTO_MAX_MB * 1024 * 1024

/**
 * Pemeriksaan di client hanya untuk kenyamanan (FE12): jenis dari browser hanyalah tebakan dari ekstensi.
 * Penentunya tetap bucket, yang menolak berkas lewat PUT.
 */
export function photoRejection(file: File): string | null {
  if (!isPhotoType(file.type)) return "Pilih foto JPG, PNG, atau WebP."
  if (file.size > PHOTO_MAX_BYTES) return `Ukuran foto paling besar ${PHOTO_MAX_MB} MB.`
  return null
}

/**
 * Penolakan server saat mencatat foto (usulan D379): server memeriksa isi berkas di Storage, bukan nama atau
 * jenis tebakan browser. Ditolak berarti berkas itu tidak akan pernah lolos, jadi mengulang tidak menolong.
 * null berarti galat lain (jaringan, 502 Storage) yang boleh dicatat lagi.
 */
export function photoRecordRejection(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null
  if (error.code === "PAYLOAD_TOO_LARGE") return `Foto ditolak. Ukurannya lebih dari ${PHOTO_MAX_MB} MB.`
  if (error.code === "UNSUPPORTED_FILE_TYPE") return "Foto ditolak. Isi berkasnya bukan foto JPG, PNG, atau WebP."
  return null
}

/** Urutan baru setelah foto di `index` digeser `delta` langkah; di luar batas tidak berubah. */
export function movePhoto(ids: string[], index: number, delta: -1 | 1): string[] {
  const target = index + delta
  if (index < 0 || index >= ids.length || target < 0 || target >= ids.length) return ids
  const next = [...ids]
  ;[next[index], next[target]] = [next[target]!, next[index]!]
  return next
}

/** "Jadikan utama" = pindah ke urutan pertama (usulan D356), urutan yang lain tetap. */
export function photoToFront(ids: string[], index: number): string[] {
  if (index <= 0 || index >= ids.length) return ids
  return [ids[index]!, ...ids.slice(0, index), ...ids.slice(index + 1)]
}
