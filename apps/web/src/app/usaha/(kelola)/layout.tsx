import { Suspense } from "react"
import { AreaGate } from "@/components/layout/area-gate"
import { SidebarShell } from "@/components/layout/sidebar-shell"
import { OfferTitleSync } from "@/features/orders/components/offer-title-sync"
import { ProviderStatusGate } from "@/features/providers/components/provider-status-gate"

// Area usaha (PRD Frontend 4.1): pemilik provider apa pun statusnya, termasuk yang masih mendaftar.
// /usaha/daftar sengaja di luar route group ini, supaya akun yang belum punya usaha tidak melihat 403 (H136, usulan D349).
// OfferTitleSync di layout: judul "(n) Tawaran baru" berlaku di semua halaman usaha (usulan D309).
// ProviderStatusGate (usulan D351) membaca pathname, jadi diberi batas Suspense untuk prerender Cache Components.
export default function UsahaLayout({ children }: LayoutProps<"/usaha">) {
  return (
    <SidebarShell areaLabel="Usaha saya" nav="usaha">
      <AreaGate area="usaha">
        <OfferTitleSync />
        <Suspense>
          <ProviderStatusGate>{children}</ProviderStatusGate>
        </Suspense>
      </AreaGate>
    </SidebarShell>
  )
}
