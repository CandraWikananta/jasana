import { safeNext } from "@/lib/safe-next"

export const ADDRESSES_HREF = "/akun/alamat"

/** Tautan "Simpan alamat" dari formulir pesan: setelah tersimpan, pengguna kembali ke formulir itu (usulan D429). */
export function newAddressHref(listingId: string): string {
  return `${ADDRESSES_HREF}/baru?next=${encodeURIComponent(`/pesan/${listingId}`)}`
}

/** Halaman asal formulir alamat. Hanya formulir pesan yang diterima; selain itu kembali ke daftar alamat. */
export function addressReturn(next: string | null): { href: string; label: string } {
  const path = safeNext(next)
  if (path?.startsWith("/pesan/")) return { href: path, label: "Kembali ke formulir pesan" }
  return { href: ADDRESSES_HREF, label: "Kembali ke Alamat tersimpan" }
}
