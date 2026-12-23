import { BrandLogo } from "@/components/layout/brand-logo"
import { AreaGate } from "@/components/layout/area-gate"
import { BottomNav } from "@/components/layout/bottom-nav"
import { EmailVerificationBanner } from "@/components/layout/email-verification-banner"
import { HeaderAccount } from "@/components/layout/header-account"
import { AreaSidebar } from "@/components/layout/sidebar-shell"
import { OfferTitleSync } from "@/features/orders/components/offer-title-sync"
import { WorkerPresence } from "@/features/workers/components/worker-presence"

// Area pekerja (PRD Frontend 4.1, usulan D441 sampai D445): satu pohon komponen untuk semua lebar, yang berubah
// hanya kelas CSS. Di bawah md persis tampilan HP (satu kolom max-w-md, navigasi bawah); md sampai lg kolom
// max-w-2xl dengan navigasi bawah; mulai lg sidebar 248 px dan konten sampai max-w-6xl. WorkerPresence (lokasi
// dan denyut selama toggle menyala) dan judul "(n) Tawaran baru" terpasang tepat sekali di sini, jangan
// merender versi HP dan desktop berdampingan, karena itu menggandakan geolocation, socket, dan denyut.
export default function PekerjaLayout({ children }: LayoutProps<"/pekerja">) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-card shadow-sm">
        <div className="mx-auto flex h-16 max-w-md items-center gap-3 px-4 md:max-w-2xl lg:max-w-none lg:px-6">
          <BrandLogo href="/" />
          <span className="text-sm font-semibold text-muted-foreground">Pekerja</span>
          <HeaderAccount size="lg" notificationsHref="/pekerja/notifikasi" />
        </div>
      </header>
      <EmailVerificationBanner />
      <div className="flex flex-1">
        <AreaSidebar nav="pekerja" touch="lg" />
        <main
          id="konten"
          tabIndex={-1}
          className="mx-auto w-full min-w-0 max-w-md flex-1 px-4 pt-6 pb-nav-safe outline-none md:max-w-2xl lg:mx-0 lg:max-w-6xl lg:px-6 lg:pb-6"
        >
          <AreaGate area="pekerja">
            <WorkerPresence />
            <OfferTitleSync source="worker" />
            {children}
          </AreaGate>
        </main>
      </div>
      <BottomNav nav="pekerja" />
    </div>
  )
}
