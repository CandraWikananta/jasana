"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useId, useRef, useState } from "react"
import { toast } from "sonner"
import { ErrorState } from "@/components/shared/error-state"
import { MoneyText } from "@/components/shared/money-text"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { usePublicSettings } from "@/features/settings/queries"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import { formatRupiah } from "@/lib/format"
import type { PublicSettings, Wallet, Withdrawal } from "@/types/api/wallet"
import { useWallet } from "../queries"
import { canWithdraw, minimumAmount } from "../withdrawal"
import { LedgerTable, WithdrawalsTable } from "./wallet-tables"
import { WithdrawalForm } from "./withdrawal-form"

const TABS = [
  { value: "riwayat", label: "Riwayat saldo" },
  { value: "pencairan", label: "Pencairan" },
] as const
type Tab = (typeof TABS)[number]["value"]

const parseTab = (value: string | null): Tab => (value === "pencairan" ? "pencairan" : "riwayat")
const parsePage = (value: string | null) => {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : 1
}

/**
 * /usaha/saldo (PRD Frontend 5.11, W6). Formulir Tarik saldo dan dialognya di dalam ResetOnLeave, jadi dibuang
 * saat halaman ditinggal (pola D263, D284). Tab dan halaman tabel disimpan di URL (DS 10).
 */
export function WalletPage() {
  return (
    <ResetOnLeave>
      <WalletView />
    </ResetOnLeave>
  )
}

function WalletView() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const tab = parseTab(params.get("tab"))
  const page = parsePage(params.get("halaman"))
  const href = (next: { tab: Tab; page: number }) => `${pathname}?tab=${next.tab}${next.page > 1 ? `&halaman=${next.page}` : ""}`

  return (
    <div className="flex w-full flex-col gap-8">
      <h1 className="text-h1 font-bold text-balance">Saldo</h1>
      <Balances onWithdrawn={() => router.replace(href({ tab: "pencairan", page: 1 }), { scroll: false })} />
      <Tabs value={tab} onValueChange={(next) => router.replace(href({ tab: parseTab(next), page: 1 }), { scroll: false })}>
        <TabsList className="w-full sm:w-auto">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="px-3">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={tab} className="pt-2">
          {tab === "riwayat" ? (
            <LedgerTable page={page} href={(p) => href({ tab, page: p })} />
          ) : (
            <WithdrawalsTable page={page} href={(p) => href({ tab, page: p })} />
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}

function Balances({ onWithdrawn }: { onWithdrawn: () => void }) {
  const wallet = useWallet()
  const settings = usePublicSettings()
  const [open, setOpen] = useState(false)
  const openRef = useRef<HTMLButtonElement>(null)

  if (wallet.isPending) {
    return (
      <div className="grid gap-4 md:grid-cols-2" aria-busy="true" aria-label="Memuat saldo">
        <Skeleton className="h-36 w-full rounded-lg" />
        <Skeleton className="h-36 w-full rounded-lg" />
      </div>
    )
  }
  if (!wallet.data) {
    return <ErrorState message={getErrorMessage(wallet.error instanceof ApiError ? wallet.error.code : null)} onRetry={() => void wallet.refetch()} />
  }

  function done(w: Withdrawal) {
    setOpen(false)
    toast.success(`Pencairan ${formatRupiah(w.net_amount)} diajukan. Menunggu persetujuan admin.`)
    onWithdrawn()
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <BalanceCard title="Saldo tersedia" amount={wallet.data.balance_available} note="Bisa ditarik ke rekening bank.">
          {!open && (
            <WithdrawAction
              wallet={wallet.data}
              settings={settings.data}
              settingsError={settings.isError && !settings.data}
              onRetry={() => void settings.refetch()}
              buttonRef={openRef}
              onOpen={() => setOpen(true)}
            />
          )}
        </BalanceCard>
        <BalanceCard title="Saldo tertahan" amount={wallet.data.balance_pending} note="Dana pesanan ditahan sampai batas komplain lewat." />
      </div>
      {open && settings.data && (
        <section aria-labelledby="judul-tarik" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 md:p-6">
          <h2 id="judul-tarik" className="text-h3 font-semibold">
            Tarik saldo
          </h2>
          <WithdrawalForm
            limits={{ ...settings.data, balance_available: wallet.data.balance_available }}
            onDone={done}
            onCancel={() => {
              setOpen(false)
              requestAnimationFrame(() => openRef.current?.focus())
            }}
          />
        </section>
      )}
    </div>
  )
}

function BalanceCard({ title, amount, note, children }: { title: string; amount: number; note: string; children?: React.ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 md:p-6">
      <h2 id={id} className="text-sm font-medium text-muted-foreground">
        {title}
      </h2>
      <MoneyText amount={amount} className="text-display font-bold" />
      <p className="text-sm text-muted-foreground">{note}</p>
      {children}
    </section>
  )
}

/** Tarik saldo hanya aktif kalau saldo mencapai minimum dari server; alasannya selalu terlihat (DS 6.4). */
function WithdrawAction({
  wallet,
  settings,
  settingsError,
  onRetry,
  buttonRef,
  onOpen,
}: {
  wallet: Wallet
  settings: PublicSettings | undefined
  settingsError: boolean
  onRetry: () => void
  buttonRef: React.RefObject<HTMLButtonElement | null>
  onOpen: () => void
}) {
  const reasonId = useId()
  if (settingsError) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <p className="text-sm text-destructive">Ketentuan pencairan belum termuat.</p>
        <Button icon={ACTION_ICON.ulangi} variant="outline" size="sm" onClick={onRetry}>
          Coba lagi
        </Button>
      </div>
    )
  }
  const allowed = settings ? canWithdraw({ ...settings, balance_available: wallet.balance_available }) : false
  return (
    <div className="mt-2 flex flex-col items-start gap-2">
      <Button icon={ACTION_ICON.tarikSaldo}
        ref={buttonRef}
        loading={!settings}
        disabled={!allowed}
        aria-describedby={settings && !allowed ? reasonId : undefined}
        onClick={onOpen}
      >
        Tarik saldo
      </Button>
      {settings && !allowed && (
        <p id={reasonId} className="text-sm text-muted-foreground">
          Minimal {formatRupiah(minimumAmount(settings))} untuk menarik saldo.
        </p>
      )}
    </div>
  )
}
