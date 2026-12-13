"use client"

import { Hourglass, UserPlus, Users } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { EmptyState } from "@/components/shared/empty-state"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getCapabilities } from "@/features/auth/capabilities"
import { useMe } from "@/features/auth/queries"
import { useMyListings } from "@/features/listings/queries"
import { useMyProvider } from "@/features/providers/queries"
import { errorView } from "@/features/wallet/components/wallet-tables"
import { ACTION_ICON } from "@/lib/action-icons"
import { formatTanggal } from "@/lib/time"
import type { ProviderWorker } from "@/types/api/provider"
import { parseWorkersTab, splitWorkers, type WorkersTab } from "../logic"
import { useAllWorkers } from "../queries"
import { ActiveWorkerRow } from "./active-worker-row"
import { ApplicantSheet } from "./applicant-sheet"
import type { ChecklistListing } from "./listing-checklist"
import { WorkerListingsSheet } from "./worker-listings-sheet"

/**
 * Batas GET /providers/me/listings (paginationQuery max 100).
 * shortcut: usaha dengan lebih dari 100 jasa hanya melihat 100 terbaru di daftar centang.
 */
const LISTING_LIMIT = 100

/** /usaha/pekerja (PRD Frontend 5.10, W4c). Sheet dan dialog dibuang saat halaman ditinggal (D263, D284). */
export function WorkersPage() {
  return (
    <ResetOnLeave>
      <WorkersContent />
    </ResetOnLeave>
  )
}

function WorkersContent() {
  const { data: me } = useMe()
  const caps = getCapabilities(me)
  return (
    <div className="flex w-full flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-h1 font-bold text-balance">Pekerja</h1>
        {caps.providerType === "BUSINESS" && (
          <p className="max-w-2xl text-sm text-muted-foreground text-pretty">
            Tinjau pelamar, atur siapa yang bisa ditugaskan, dan jasa yang dikerjakan tiap pekerja.
          </p>
        )}
      </header>
      {caps.providerType === "INDIVIDUAL" ? (
        <IndividualInvite />
      ) : caps.providerType === "BUSINESS" && me?.provider ? (
        <BusinessWorkers providerId={me.provider.id} />
      ) : (
        <ListSkeleton />
      )}
    </div>
  )
}

/** D47: usaha perorangan diajak naik tipe; pengajuan yang sedang ditinjau tidak diajak dua kali. */
function IndividualInvite() {
  const provider = useMyProvider()
  if (provider.isPending) return <ListSkeleton />
  const waiting = provider.data?.requested_provider_type === "BUSINESS"
  return waiting ? (
    <EmptyState
      icon={Hourglass}
      title="Pengajuan naik tipe sedang diperiksa admin"
      description="Setelah admin menyetujui usahamu jadi usaha dengan pekerja, lamaran pekerja bisa masuk dan dikelola di sini."
      className="rounded-lg border border-dashed border-border"
      action={
        <Button asChild variant="outline">
          <Link href="/usaha/profil">Lihat profil usaha</Link>
        </Button>
      }
    />
  ) : (
    <EmptyState
      icon={UserPlus}
      title="Tambah pekerja"
      description="Usaha perorangan dikerjakan sendiri oleh pemiliknya. Ajukan naik tipe jadi usaha dengan pekerja untuk menerima lamaran dan menugaskan orang lain."
      className="rounded-lg border border-dashed border-border"
      action={
        <Button asChild>
          <Link href="/usaha/profil#judul-tipe-usaha">
              <ACTION_ICON.naikTipe aria-hidden />
              Ajukan naik tipe
            </Link>
        </Button>
      }
    />
  )
}

function BusinessWorkers({ providerId }: { providerId: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const tab = parseWorkersTab(params.get("tab"))
  const workers = useAllWorkers()
  const listings = useMyListings({ page: 1, limit: LISTING_LIMIT })
  const [reviewing, setReviewing] = useState<ProviderWorker | null>(null)
  const [mapping, setMapping] = useState<ProviderWorker | null>(null)

  const setTab = (next: WorkersTab) => {
    const query = new URLSearchParams(params)
    if (next === "pelamar") query.delete("tab")
    else query.set("tab", next)
    const text = query.toString()
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false })
  }

  if (workers.isPending) return <ListSkeleton />
  if (!workers.data) return errorView(workers.error, () => void workers.refetch())

  const { applicants, active } = splitWorkers(workers.data)
  const ownListings: ChecklistListing[] = (listings.data?.data ?? []).map((l) => ({ id: l.id, title: l.title, status: l.status }))

  // Lebar baca dibatasi: baris berisi label, petunjuk, dan Switch terlalu berjauhan di layar lebar.
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Tabs value={tab} onValueChange={(next) => setTab(parseWorkersTab(next))}>
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="pelamar" className="px-4">
            Pelamar
            <span className="tabular-nums">{applicants.length}</span>
          </TabsTrigger>
          <TabsTrigger value="aktif" className="px-4">
            Aktif
            <span className="tabular-nums">{active.length}</span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === "pelamar" ? (
        applicants.length === 0 ? (
          <EmptyState
            icon={UserPlus}
            title="Belum ada pelamar"
            description="Calon pekerja melamar dari halaman profil usahamu. Lamaran baru tampil di sini."
            className="rounded-lg border border-dashed border-border"
            action={
              <Button asChild variant="outline">
                <Link href={`/penyedia/${providerId}`}>Lihat profil usaha</Link>
              </Button>
            }
          />
        ) : (
          <ul aria-label="Pelamar" className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {applicants.map((applicant) => (
              <li key={applicant.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="font-semibold break-words">{applicant.display_name}</p>
                  <p className="text-sm text-muted-foreground">
                    Melamar {formatTanggal(applicant.created_at)} · <span className="tabular-nums">{applicant.listings.length}</span> jasa
                    dipilih
                  </p>
                </div>
                <Button icon={ACTION_ICON.periksa} variant="outline" className="self-start sm:self-center" onClick={() => setReviewing(applicant)}>
                  Tinjau lamaran
                </Button>
              </li>
            ))}
          </ul>
        )
      ) : active.length === 0 ? (
        // Tidak mungkin terjadi untuk usaha VERIFIED (pemilik selalu pekerja, D33), tapi state kosong tetap ada.
        <EmptyState icon={Users} title="Belum ada pekerja aktif" description="Pekerja yang lamarannya kamu setujui tampil di sini." />
      ) : (
        <ul aria-label="Pekerja aktif" className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {active.map((worker) => (
            <li key={worker.id}>
              <ActiveWorkerRow worker={worker} active={active} ownListings={ownListings} onMap={() => setMapping(worker)} />
            </li>
          ))}
        </ul>
      )}

      <ApplicantSheet
        applicant={reviewing}
        listings={ownListings}
        listingsState={listings.isPending ? "loading" : listings.isError ? "error" : "ready"}
        onRetryListings={() => void listings.refetch()}
        onClose={() => setReviewing(null)}
      />
      <WorkerListingsSheet
        worker={mapping}
        listings={ownListings}
        listingsState={listings.isPending ? "loading" : listings.isError ? "error" : "ready"}
        onRetryListings={() => void listings.refetch()}
        onClose={() => setMapping(null)}
      />
    </div>
  )
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Memuat pekerja">
      <Skeleton className="h-10 w-56 rounded-md" />
      <Skeleton className="h-20 w-full rounded-lg" />
      <Skeleton className="h-20 w-full rounded-lg" />
    </div>
  )
}
