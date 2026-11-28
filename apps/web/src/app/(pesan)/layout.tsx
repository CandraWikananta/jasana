import { AreaGate } from "@/components/layout/area-gate"
import { SiteHeader } from "@/components/layout/site-header"

// Formulir pesan (usulan D275): area pelanggan tanpa navigasi bawah dan tanpa widget Asisten (D271),
// supaya bar Kirim pesanan di HP tidak bertumpuk dengan navigasi dan alurnya tetap fokus.
export default function PesanLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="konten" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-nav-safe outline-none md:px-6 lg:pb-16">
        <AreaGate area="pelanggan">{children}</AreaGate>
      </main>
    </div>
  )
}
