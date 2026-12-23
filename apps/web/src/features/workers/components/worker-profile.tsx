"use client"

import { Briefcase } from "lucide-react"
import Link from "next/link"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { LINK_CLASS } from "@/components/shared/link-class"
import { EnumBadge } from "@/components/shared/status-badge"
import { Skeleton } from "@/components/ui/skeleton"
import { ApiError } from "@/lib/api-client"
import { LISTING_STATUS_META, MEMBERSHIP_STATUS_META, PROVIDER_TYPE_LABEL } from "@/lib/enum-labels"
import { getErrorMessage } from "@/lib/error-messages"
import { formatTanggal } from "@/lib/time"
import type { ListingStatus } from "@/types/api/enums"
import { useMyMembership } from "../queries"

const CARD = "flex flex-col gap-4 rounded-lg border border-border bg-card p-4"

/**
 * /pekerja/profil (PRD Frontend 4.2): keanggotaan dan jasa yang dipetakan, dari GET /workers/me. Baca saja:
 * pemetaan dan kesediaan ditugaskan diatur pemilik usaha (D39, D50). Usulan D442: paling lebar max-w-2xl supaya
 * pasangan label dan nilai tidak terpisah jauh di desktop.
 */
export function WorkerProfile() {
  const membership = useMyMembership()

  return (
    <div className="flex w-full max-w-2xl flex-col gap-6">
      <h1 className="text-h1 font-bold text-balance">Profil pekerja</h1>
      {membership.isPending ? (
        <div className="flex flex-col gap-4" aria-busy="true" aria-label="Memuat profil">
          <Skeleton className="h-48 w-full rounded-lg" />
          <Skeleton className="h-40 w-full rounded-lg" />
        </div>
      ) : !membership.data ? (
        <ErrorState
          message={getErrorMessage(membership.error instanceof ApiError ? membership.error.code : null)}
          onRetry={() => void membership.refetch()}
        />
      ) : (
        <Loaded m={membership.data} />
      )}
    </div>
  )
}

function Loaded({ m }: { m: NonNullable<ReturnType<typeof useMyMembership>["data"]> }) {
  const business = m.provider.business_name ?? m.display_name
  return (
    <>
      <section aria-labelledby="judul-keanggotaan" className={CARD}>
        <h2 id="judul-keanggotaan" className="text-h3 font-semibold">
          Keanggotaan
        </h2>
        <dl className="flex flex-col gap-3 text-sm">
          <Row term="Nama di usaha">{m.display_name}</Row>
          <Row term="Usaha">
            {business}
            {/* "Usaha" di bawah nama usaha hanya mengulang judul baris; jenisnya disebut untuk perorangan saja. */}
            {m.provider.provider_type === "INDIVIDUAL" && (
              <span className="block font-normal text-muted-foreground">{PROVIDER_TYPE_LABEL.INDIVIDUAL}</span>
            )}
          </Row>
          <Row term="Peran">{m.is_owner ? "Pemilik dan pekerja" : "Pekerja"}</Row>
          <Row term="Status">
            <EnumBadge meta={MEMBERSHIP_STATUS_META[m.membership_status]} />
          </Row>
          <Row term="Bisa ditugaskan">
            {m.accepts_assignments ? "Ya" : "Tidak, dimatikan pemilik usaha"}
          </Row>
          {m.approved_at && <Row term="Bergabung sejak">{formatTanggal(m.approved_at)}</Row>}
        </dl>
      </section>

      <section aria-labelledby="judul-jasa" className="flex flex-col gap-3">
        <h2 id="judul-jasa" className="text-h3 font-semibold">
          Jasa yang dipetakan
        </h2>
        <p className="text-sm text-muted-foreground">Kamu hanya bisa ditugaskan ke jasa di bawah ini. Pemetaannya diatur pemilik usaha.</p>
        {m.listings.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="Belum ada jasa yang dipetakan"
            description="Minta pemilik usaha memetakanmu ke jasa yang bisa kamu kerjakan."
            className="rounded-lg border border-dashed border-border"
          />
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
            {m.listings.map((listing) => (
              <li key={listing.id} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3">
                {/* Hanya jasa ACTIVE yang punya halaman publik. */}
                {listing.status === "ACTIVE" ? (
                  <Link href={`/listing/${listing.id}`} className={`${LINK_CLASS} min-w-0 break-words`}>
                    {listing.title}
                  </Link>
                ) : (
                  <span className="min-w-0 break-words font-medium">{listing.title}</span>
                )}
                <EnumBadge meta={LISTING_STATUS_META[listing.status as ListingStatus]} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  )
}
