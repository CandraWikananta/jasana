"use client"

import { useQueryClient } from "@tanstack/react-query"
import { Briefcase, HardHat, LogOut, ShieldCheck, ShoppingBag, Store, UserRound, type LucideIcon } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Suspense, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { getCapabilities, type Area } from "@/features/auth/capabilities"
import { useMe } from "@/features/auth/queries"
import { ACTION_ICON } from "@/lib/action-icons"
import { getErrorMessage } from "@/lib/error-messages"
import { loginHref, registerHref } from "@/lib/safe-next"
import { isSessionSuspended, logout, refreshSession } from "@/lib/session"
import { cn } from "@/lib/utils"
import { useSessionStatus } from "@/lib/use-session-status"
import { headerAccountView } from "./header-account-state"
import { NotificationBell } from "./notification-bell"

/** Dua huruf pertama dari dua kata pertama nama, untuk avatar tanpa foto (Design System 5). */
export function initials(fullName: string | undefined): string {
  const words = (fullName ?? "").trim().split(/\s+/).filter(Boolean)
  return words.slice(0, 2).map((word) => word[0]!.toUpperCase()).join("") || "?"
}

// Pengalih area di menu avatar (PRD Frontend 4.1, D220): hanya area yang dimiliki akun ini.
const AREA_LINKS: Record<Area, { href: string; label: string; icon: LucideIcon }> = {
  pelanggan: { href: "/pesanan", label: "Mode pelanggan", icon: ShoppingBag },
  usaha: { href: "/usaha", label: "Usaha saya", icon: Briefcase },
  pekerja: { href: "/pekerja", label: "Mode pekerja", icon: HardHat },
  admin: { href: "/admin", label: "Panel admin", icon: ShieldCheck },
}

interface HeaderAccountProps {
  /** Header publik: tautan Pesanan dan Bell mulai md, karena navigasi bawah pelanggan hanya di HP. */
  customerLinks?: boolean
  /** lg: pemicu avatar 48 px untuk area pekerja (DS 11). */
  size?: "md" | "lg"
  /** Lonceng di semua lebar untuk area usaha, pekerja, dan admin (usulan D372): halaman notifikasi area itu. */
  notificationsHref?: string
}

// Bagian kanan header. Status sesi baru diketahui di browser, jadi selama "unknown"
// tampil kerangka seukuran tombol supaya header tidak meloncat.
export function HeaderAccount(props: HeaderAccountProps) {
  // usePathname di rute dinamis (/listing/[id]) menghambat prerender Cache Components tanpa batas
  // Suspense. Kerangkanya sama dengan status "unknown", jadi tidak ada loncatan tampilan.
  return (
    <Suspense fallback={<AccountSkeleton customerLinks={props.customerLinks} />}>
      <HeaderAccountInner {...props} />
    </Suspense>
  )
}

/** Daftar (header publik, usulan D424) tidak muat bersama logo di layar yang sangat sempit. */
const REGISTER_VISIBILITY = "max-[360px]:hidden"

function AccountSkeleton({ customerLinks = false }: { customerLinks?: boolean }) {
  return (
    <div className="ml-auto flex items-center gap-2">
      <Skeleton className="h-11 w-20" />
      {customerLinks && <Skeleton className={cn("h-11 w-20", REGISTER_VISIBILITY)} />}
    </div>
  )
}

function HeaderAccountInner({ customerLinks = false, size = "md", notificationsHref }: HeaderAccountProps) {
  const status = useSessionStatus()
  const pathname = usePathname()

  const view = headerAccountView(status, status === "guest" && isSessionSuspended())
  if (view === "skeleton") return <AccountSkeleton customerLinks={customerLinks} />
  if (view === "retry") return <ResumeButton />
  if (view === "login") {
    // Tanpa ikon (usulan D424): dua tombol bersebelahan ini sudah jelas dari katanya. Daftar berwarna primary di
    // setiap halaman publik, pengecualian tercatat dari satu primary per tampilan.
    return (
      <div className="ml-auto flex items-center gap-2">
        <Button asChild variant="outline">
          <Link href={pathname === "/" ? "/masuk" : loginHref(pathname)}>Masuk</Link>
        </Button>
        {customerLinks && (
          <Button asChild className={REGISTER_VISIBILITY}>
            <Link href={pathname === "/" ? "/daftar" : registerHref(pathname)}>Daftar</Link>
          </Button>
        )}
      </div>
    )
  }
  return (
    <div className="ml-auto flex items-center gap-2">
      {customerLinks && <CustomerLinks pathname={pathname} />}
      {notificationsHref && <NotificationBell href={notificationsHref} active={pathname === notificationsHref} />}
      <AccountMenu size={size} />
    </div>
  )
}

/**
 * Sesi tertunda (usulan D389): API sempat tidak terjangkau saat refresh. Berhasil = menu akun tampil lagi;
 * ditolak 401 = penanda dihapus dan header jadi Masuk; masih gagal = toast, tombol tetap.
 */
function ResumeButton() {
  const [pending, setPending] = useState(false)
  const resume = () => {
    setPending(true)
    refreshSession()
      .catch(() => {
        toast.error(getErrorMessage("SERVICE_UNAVAILABLE"))
      })
      .finally(() => setPending(false))
  }
  return (
    <Button icon={ACTION_ICON.ulangi} variant="outline" className="ml-auto" loading={pending} onClick={resume}>
      <span className="sr-only">Layanan sedang tidak tersedia. </span>
      {pending ? "Menyambungkan…" : "Coba lagi"}
    </Button>
  )
}

// Tautan aktif header publik (DS 6.4): teks --brand-strong bergaris bawah. Bell berupa tombol ikon
// navigasi, jadi aktifnya pucat; lencana angka --destructive bergaris putih (PRD Frontend 5.16, usulan D372).
function CustomerLinks({ pathname }: { pathname: string }) {
  const ordersActive = pathname === "/pesanan" || pathname.startsWith("/pesanan/")
  const notificationsActive = pathname === "/notifikasi"

  return (
    <nav aria-label="Menu pelanggan" className="hidden items-center gap-2 md:flex">
      <Link
        href="/pesanan"
        aria-current={ordersActive ? "page" : undefined}
        className={cn(
          "inline-flex h-11 items-center rounded-sm px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          ordersActive ? "font-semibold text-brand-strong underline underline-offset-3" : "font-medium text-foreground hover:text-muted-foreground",
        )}
      >
        Pesanan
      </Link>
      <NotificationBell href="/notifikasi" active={notificationsActive} />
    </nav>
  )
}

function AccountMenu({ size }: { size: "md" | "lg" }) {
  const { data: me } = useMe()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [leaving, setLeaving] = useState(false)

  async function handleLogout() {
    setLeaving(true)
    try {
      await logout()
    } catch {
      // Jaringan putus: sesi di memori tetap dihapus oleh logout().
    } finally {
      queryClient.clear()
      setLeaving(false)
      router.replace("/")
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Menu akun"
          className={cn(
            "flex items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
            size === "lg" ? "size-12" : "size-11",
          )}
        >
          <span className="flex size-10 items-center justify-center rounded-full bg-brand-subtle text-sm font-semibold text-brand-subtle-foreground">
            {me ? initials(me.full_name) : <Skeleton className="size-10 rounded-full" />}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate font-semibold">{me?.full_name ?? "Memuat…"}</span>
          {me && <span className="truncate text-xs text-muted-foreground">{me.email}</span>}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/akun">
            <UserRound aria-hidden />
            Akun
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {getCapabilities(me).areas.map((area) => {
          const { href, label, icon: Icon } = AREA_LINKS[area]
          return (
            <DropdownMenuItem key={area} asChild>
              <Link href={href}>
                <Icon aria-hidden />
                {label}
              </Link>
            </DropdownMenuItem>
          )
        })}
        {/* Jalan masuk pendaftaran penyedia untuk akun tanpa profil usaha (usulan D354); selain tautan footer. */}
        {me && !getCapabilities(me).hasProviderProfile && (
          <DropdownMenuItem asChild>
            <Link href="/usaha/daftar">
              <Store aria-hidden />
              Daftar jadi penyedia
            </Link>
          </DropdownMenuItem>
        )}
        {me && <DropdownMenuSeparator />}
        <DropdownMenuItem
          disabled={leaving}
          onSelect={(event) => {
            event.preventDefault()
            void handleLogout()
          }}
        >
          <LogOut aria-hidden />
          Keluar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
