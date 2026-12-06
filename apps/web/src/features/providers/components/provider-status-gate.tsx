"use client"

import { FileClock, ShieldX } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { EmptyState } from "@/components/shared/empty-state"
import { Button } from "@/components/ui/button"
import { useMe } from "@/features/auth/queries"

/**
 * Area usaha untuk penyedia yang belum VERIFIED (usulan D351). AreaGate sudah memastikan akun punya profil
 * usaha; endpoint usaha lain (requireProvider) pasti menolak 403, jadi halamannya tidak dirender dan tidak
 * memanggil API. Beranda /usaha tetap terbuka karena menampilkan status pendaftaran, begitu juga
 * /usaha/notifikasi (usulan D372). Menu sidebar dibiarkan
 * utuh supaya pemilik melihat apa yang akan tersedia.
 */
export function ProviderStatusGate({ children }: { children: React.ReactNode }) {
  const { data: me } = useMe()
  const pathname = usePathname()
  const status = me?.provider?.verification_status

  // Notifikasi hanya butuh login (GET /notifications), dan keputusan pendaftaran justru sampai lewat sana.
  if (!status || status === "VERIFIED" || pathname === "/usaha" || pathname === "/usaha/notifikasi") return children
  if (status === "SUSPENDED") {
    return (
      <EmptyState
        icon={ShieldX}
        titleAs="h1"
        className="py-16"
        title="Usahamu sedang ditangguhkan"
        description="Selama ditangguhkan, halaman ini tidak bisa dipakai. Keputusan ini diambil admin."
      />
    )
  }
  return (
    <EmptyState
      icon={FileClock}
      titleAs="h1"
      className="py-16"
      title="Selesaikan pendaftaran dulu"
      description="Halaman ini terbuka setelah admin memverifikasi usahamu."
      action={
        <Button asChild>
          <Link href="/usaha/daftar">Lihat pendaftaran</Link>
        </Button>
      }
    />
  )
}
