"use client"

import Link from "next/link"
import { BrandLogo } from "@/components/layout/brand-logo"
import { usePathname } from "next/navigation"
import { Menu } from "lucide-react"
import { Suspense, useState } from "react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { CountBadge } from "@/components/shared/count-badge"
import { usePendingApplicantCount } from "@/features/workforce/queries"
import { cn } from "@/lib/utils"
import { useAreaNavVisible } from "./area-gate"
import { EmailVerificationBanner } from "./email-verification-banner"
import { HeaderAccount } from "./header-account"
import { NAV, isActive, type NavItem, type NavName } from "./nav-items"

// Kerangka area usaha dan admin (PRD Frontend 4.1): sidebar 248 px mulai lg, di bawahnya
// menu dibuka lewat Sheet dari kiri (Design System 3).
export function SidebarShell({
  areaLabel,
  nav,
  children,
}: {
  areaLabel: string
  nav: NavName
  children: React.ReactNode
}) {
  const items = NAV[nav]
  const [open, setOpen] = useState(false)
  const showNav = useAreaNavVisible(nav)

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-card shadow-sm">
        <div className="flex h-16 items-center gap-3 px-4 md:px-6">
          {showNav && (
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Buka menu">
                  <Menu aria-hidden />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-62 p-0">
                <SheetTitle className="px-4 pt-5 pb-2 text-h3 font-semibold">{areaLabel}</SheetTitle>
                <SidebarNav items={items} onNavigate={() => setOpen(false)} />
              </SheetContent>
            </Sheet>
          )}
          <BrandLogo href="/" />
          <span className="hidden text-sm font-semibold text-muted-foreground sm:inline">{areaLabel}</span>
          <HeaderAccount notificationsHref={`/${nav}/notifikasi`} />
        </div>
      </header>
      <EmailVerificationBanner />
      <div className="flex flex-1">
        <AreaSidebar nav={nav} />
        <main id="konten" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 outline-none md:px-6">{children}</main>
      </div>
    </div>
  )
}

/**
 * Sidebar 248 px mulai lg (DS 3), dipakai SidebarShell dan layout pekerja (usulan D441). Di bawah lg disembunyikan
 * lewat CSS, bukan dilepas. `touch="lg"`: item 48 px untuk area pekerja (PRD Frontend 5.7, usulan D445).
 */
export function AreaSidebar({ nav, touch = "md" }: { nav: NavName; touch?: NavTouch }) {
  if (!useAreaNavVisible(nav)) return null
  return (
    <aside className="hidden w-62 shrink-0 border-r border-border bg-card lg:block">
      <div className="sticky top-16 py-4">
        <SidebarNav items={NAV[nav]} touch={touch} />
      </div>
    </aside>
  )
}

type NavTouch = "md" | "lg"

function SidebarNav({ items, onNavigate, touch = "md" }: { items: NavItem[]; onNavigate?: () => void; touch?: NavTouch }) {
  return (
    <nav aria-label="Menu area">
      <Suspense fallback={<NavLinks items={items} pathname="" onNavigate={onNavigate} touch={touch} />}>
        <ActiveNavLinks items={items} onNavigate={onNavigate} touch={touch} />
      </Suspense>
    </nav>
  )
}

function ActiveNavLinks(props: { items: NavItem[]; onNavigate?: () => void; touch: NavTouch }) {
  return <NavLinks {...props} pathname={usePathname()} />
}

/** Jumlah pelamar di menu Pekerja (usulan D396, H229). Nol atau bukan usaha BUSINESS: tanpa lencana. */
function ApplicantsBadge({ active }: { active: boolean }) {
  return <CountBadge count={usePendingApplicantCount()} label="pelamar baru" active={active} />
}

// Penanda posisi pucat (D243, DS 6.4): hijau solid hanya milik tombol `now` dan titik live.
// Di-export untuk galeri /dev/ui dengan pathname tetap.
export function NavLinks({
  items,
  pathname,
  onNavigate,
  touch = "md",
}: {
  items: NavItem[]
  pathname: string
  onNavigate?: () => void
  touch?: NavTouch
}) {
  return (
    <ul className="flex flex-col gap-1 px-3">
      {items.map((item) => {
        const active = isActive(item, pathname)
        const Icon = item.icon
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 text-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
                touch === "lg" ? "h-12" : "h-11",
                active ? "bg-brand-subtle font-semibold text-brand-subtle-foreground" : "font-medium text-foreground hover:bg-muted",
              )}
            >
              <Icon aria-hidden className={cn("size-6", active ? "text-brand-subtle-foreground" : "text-muted-foreground")} />
              <span className="flex-1">{item.label}</span>
              {item.badge === "applicants" && <ApplicantsBadge active={active} />}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
