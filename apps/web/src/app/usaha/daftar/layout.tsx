import { AreaGate } from "@/components/layout/area-gate"
import { SiteHeader } from "@/components/layout/site-header"

// Pendaftaran penyedia (PRD Frontend 5.8, usulan D349): di luar area usaha, karena pemohonnya belum punya
// usaha dan AreaGate "usaha" akan menjawab 403 (H136). Kerangkanya sama dengan formulir pesan (usulan D275):
// header tanpa navigasi bawah dan tanpa widget Asisten, siapa pun yang sudah masuk boleh membuka.
export default function DaftarUsahaLayout({ children }: LayoutProps<"/usaha/daftar">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="konten" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-16 outline-none md:px-6">
        <AreaGate area="pelanggan">{children}</AreaGate>
      </main>
    </div>
  )
}
