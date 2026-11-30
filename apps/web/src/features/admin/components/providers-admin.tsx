"use client"

import { ExternalLink, FileText, Store } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { EnumBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import { Pagination } from "@/components/ui/pagination"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { errorView, pagesOf, TableSkeleton, When } from "@/features/wallet/components/wallet-tables"
import { ApiError } from "@/lib/api-client"
import { KYC_DOCUMENT_LABEL, KYC_DOCUMENT_STATUS_META, PROVIDER_TYPE_LABEL, VERIFICATION_STATUS_META } from "@/lib/enum-labels"
import { getErrorMessage } from "@/lib/error-messages"
import { formatAngka } from "@/lib/format"
import { formatTanggalJam } from "@/lib/time"
import type { ApplicationDetail } from "@/types/api/admin"
import type { ProviderVerificationStatus } from "@/types/api/auth"
import { useApplication, useApplications, useApproveApplication, useDecideTypeUpgrade, useRejectApplication, useTypeUpgrades } from "../queries"
import { DecisionDialog, DetailRow, ReasonField, reasonError, StatusFilter, useQueueParams, type PendingDecision } from "./admin-shared"

const STATUSES = ["PENDING", "VERIFIED", "REJECTED", "SUSPENDED", "DRAFT"] as const satisfies readonly ProviderVerificationStatus[]
const OPTIONS = STATUSES.map((s) => ({ value: s, label: VERIFICATION_STATUS_META[s].label }))
const BUSINESS_DOCS: ReadonlySet<string> = new Set(["NPWP", "CERTIFICATE", "BUSINESS_LICENSE"])

const nameOf = (p: { business_name: string | null; applicant: { full_name: string } }) => p.business_name ?? p.applicant.full_name

// ---------------------------------------------------------------------------
// /admin/penyedia
// ---------------------------------------------------------------------------

/** /admin/penyedia (PRD Frontend 5.17): verifikasi identitas usaha. */
export function ApplicationsAdmin() {
  return (
    <ResetOnLeave>
      <ApplicationsView />
    </ResetOnLeave>
  )
}

function ApplicationsView() {
  const params = useQueueParams(STATUSES, "PENDING")
  // Endpoint ini selalu memfilter (bawaan PENDING), jadi tanpa pilihan Semua.
  const status = params.status ?? "PENDING"
  const { data, error, isPending, refetch } = useApplications(status, params.page)
  const [selected, setSelected] = useState<string | null>(null)

  return (
    <div className="flex w-full flex-col gap-6">
      <h1 className="text-h1 font-bold text-balance">Pendaftaran penyedia</h1>
      <StatusFilter value={status} options={OPTIONS} onChange={(s) => params.setStatus(s ?? "PENDING")} allowAll={false} />
      {isPending ? (
        <TableSkeleton label="Memuat pendaftaran" columns={5} />
      ) : !data ? (
        errorView(error, () => void refetch())
      ) : (data.meta?.total ?? data.data.length) === 0 ? (
        <EmptyState
          icon={Store}
          title="Tidak ada pendaftaran"
          description={`Belum ada usaha berstatus ${VERIFICATION_STATUS_META[status].label.toLowerCase()}.`}
          className="rounded-lg border border-dashed border-border"
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Table label="Antrean pendaftaran penyedia">
            <TableHeader>
              <TableRow>
                <TableHead>Diperbarui</TableHead>
                <TableHead>Pemohon</TableHead>
                <TableHead>Tipe</TableHead>
                <TableHead numeric>Dokumen baru</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Aksi</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>
                    <When iso={a.updated_at} />
                  </TableCell>
                  <TableCell>
                    <span className="block font-medium">{nameOf(a)}</span>
                    <span className="block text-muted-foreground">{a.applicant.email}</span>
                  </TableCell>
                  <TableCell>{PROVIDER_TYPE_LABEL[a.provider_type]}</TableCell>
                  <TableCell numeric className="tabular-nums">
                    {formatAngka(a.document_count)}
                  </TableCell>
                  <TableCell>
                    <EnumBadge meta={VERIFICATION_STATUS_META[a.verification_status]} />
                  </TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" onClick={() => setSelected(a.id)}>
                      Periksa<span className="sr-only">{` pendaftaran ${nameOf(a)}`}</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination page={params.page} totalPages={pagesOf(data.meta?.total)} href={(p) => params.href({ page: p })} />
        </div>
      )}
      <ProviderSheet profileId={selected} mode="application" onClose={() => setSelected(null)} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// /admin/perubahan-tipe
// ---------------------------------------------------------------------------

/** /admin/perubahan-tipe (D47): hanya naik ke Usaha yang masuk antrean. */
export function TypeUpgradesAdmin() {
  return (
    <ResetOnLeave>
      <TypeUpgradesView />
    </ResetOnLeave>
  )
}

function TypeUpgradesView() {
  const params = useQueueParams([] as const, null)
  const { data, error, isPending, refetch } = useTypeUpgrades(params.page)
  const [selected, setSelected] = useState<string | null>(null)

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-h1 font-bold text-balance">Perubahan tipe</h1>
        <p className="text-muted-foreground">Pengajuan naik dari Perorangan ke Usaha. Turun ke Perorangan berlaku langsung tanpa persetujuan.</p>
      </div>
      {isPending ? (
        <TableSkeleton label="Memuat pengajuan perubahan tipe" columns={4} />
      ) : !data ? (
        errorView(error, () => void refetch())
      ) : (data.meta?.total ?? data.data.length) === 0 ? (
        <EmptyState
          icon={Store}
          title="Tidak ada pengajuan"
          description="Pengajuan naik tipe ke Usaha dari pemilik tampil di sini."
          className="rounded-lg border border-dashed border-border"
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Table label="Antrean perubahan tipe">
            <TableHeader>
              <TableRow>
                <TableHead>Diperbarui</TableHead>
                <TableHead>Usaha</TableHead>
                <TableHead>Dokumen usaha</TableHead>
                <TableHead>
                  <span className="sr-only">Aksi</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <When iso={r.updated_at} />
                  </TableCell>
                  <TableCell>
                    <span className="block font-medium">{nameOf(r)}</span>
                    <span className="block text-muted-foreground">{r.applicant.full_name}</span>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    {r.business_documents.length === 0 ? (
                      <span className="text-muted-foreground">Belum diunggah</span>
                    ) : (
                      r.business_documents.map((d) => KYC_DOCUMENT_LABEL[d.document_type]).join(", ")
                    )}
                  </TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" onClick={() => setSelected(r.id)}>
                      Periksa<span className="sr-only">{` pengajuan ${nameOf(r)}`}</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination page={params.page} totalPages={pagesOf(data.meta?.total)} href={(p) => params.href({ page: p })} />
        </div>
      )}
      <ProviderSheet profileId={selected} mode="type-upgrade" onClose={() => setSelected(null)} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Sheet bersama
// ---------------------------------------------------------------------------

/**
 * Detail lewat GET /admin/provider-applications/:id, satu-satunya sumber signed URL dokumen (D80), juga untuk
 * perubahan tipe (H201). Dokumen dibuka di tab baru, tidak lewat next/image (aturan web, jebakan 13).
 */
function ProviderSheet({ profileId, mode, onClose }: { profileId: string | null; mode: "application" | "type-upgrade"; onClose: () => void }) {
  const detail = useApplication(profileId)
  const approveApp = useApproveApplication()
  const rejectApp = useRejectApplication()
  const decideType = useDecideTypeUpgrade()
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState("")
  const [reasonErr, setReasonErr] = useState<string | null>(null)
  const [decision, setDecision] = useState<PendingDecision | null>(null)
  const reasonRef = useRef<HTMLTextAreaElement>(null)
  const busy = approveApp.isPending || rejectApp.isPending || decideType.isPending

  function close() {
    setRejecting(false)
    setReason("")
    setReasonErr(null)
    onClose()
  }

  const p = detail.data
  const upgrade = mode === "type-upgrade"
  const docs = p ? (upgrade ? p.documents.filter((d) => BUSINESS_DOCS.has(d.document_type) && d.status === "PENDING") : p.documents) : []
  const actionable = p ? (upgrade ? p.verification_status === "VERIFIED" && p.requested_provider_type === "BUSINESS" : p.verification_status === "PENDING") : false
  const canApprove = actionable && (upgrade ? docs.length > 0 : p?.missing_documents.length === 0)

  function askApprove(profile: ApplicationDetail) {
    setDecision({
      title: upgrade ? "Setujui naik tipe ke Usaha?" : "Verifikasi usaha ini?",
      description: (
        <p>
          {upgrade
            ? `${nameOf(profile)} menjadi tipe Usaha dan bisa menambah pekerja. Dokumen usaha ditandai disetujui.`
            : `${nameOf(profile)} terverifikasi. Saldo usaha dan keanggotaan pemilik sebagai pekerja dibuat, dan jasanya bisa tayang.`}
        </p>
      ),
      confirmLabel: upgrade ? "Setujui" : "Verifikasi",
      pendingLabel: "Menyimpan…",
      run: async () => {
        if (upgrade) await decideType.mutateAsync([profile.id, null])
        else await approveApp.mutateAsync([profile.id])
        toast.success(upgrade ? "Perubahan tipe disetujui" : "Usaha terverifikasi")
        close()
      },
    })
  }

  function askReject(profile: ApplicationDetail) {
    const err = reasonError(reason)
    setReasonErr(err)
    if (err) {
      reasonRef.current?.focus()
      return
    }
    setDecision({
      title: upgrade ? "Tolak perubahan tipe?" : "Tolak pendaftaran ini?",
      description: <p>{`Alasan dikirim ke ${profile.applicant.full_name}. ${upgrade ? "Tipe usaha tetap Perorangan." : "Pemohon bisa mengunggah ulang dokumen."}`}</p>,
      confirmLabel: "Tolak",
      pendingLabel: "Menolak…",
      destructive: true,
      run: async () => {
        if (upgrade) await decideType.mutateAsync([profile.id, reason.trim()])
        else await rejectApp.mutateAsync([profile.id, reason.trim()])
        toast.success(upgrade ? "Perubahan tipe ditolak" : "Pendaftaran ditolak")
        close()
      },
    })
  }

  return (
    <>
      <Sheet open={profileId !== null} onOpenChange={(open) => !open && !busy && close()}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader className="pr-14">
            <SheetTitle>{p ? nameOf(p) : upgrade ? "Pengajuan perubahan tipe" : "Pendaftaran penyedia"}</SheetTitle>
            <SheetDescription asChild>
              <div>{p && <EnumBadge meta={VERIFICATION_STATUS_META[p.verification_status]} />}</div>
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-4">
            {detail.isPending && (
              <div className="flex flex-col gap-3" aria-busy="true" aria-label="Memuat rincian">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            )}
            {!detail.isPending && !p && (
              <ErrorState message={getErrorMessage(detail.error instanceof ApiError ? detail.error.code : null)} onRetry={() => void detail.refetch()} />
            )}
            {p && (
              <>
                <dl className="flex flex-col gap-4">
                  <DetailRow label="Pemilik">{p.applicant.full_name}</DetailRow>
                  <DetailRow label="Kontak">
                    <span className="block">{p.applicant.email}</span>
                    <span className="block tabular-nums">{p.applicant.phone}</span>
                  </DetailRow>
                  <DetailRow label="Tipe">
                    {upgrade ? `${PROVIDER_TYPE_LABEL[p.provider_type]}, mengajukan ${PROVIDER_TYPE_LABEL.BUSINESS}` : PROVIDER_TYPE_LABEL[p.provider_type]}
                  </DetailRow>
                  {p.base_address && <DetailRow label="Lokasi basis">{p.base_address}</DetailRow>}
                  <DetailRow label="Diperbarui">{formatTanggalJam(p.updated_at)}</DetailRow>
                  {p.rejection_reason && <DetailRow label="Alasan penolakan sebelumnya">{p.rejection_reason}</DetailRow>}
                </dl>

                <section aria-labelledby="judul-dokumen" className="flex flex-col gap-2">
                  <h3 id="judul-dokumen" className="text-sm font-semibold">
                    {upgrade ? "Dokumen usaha" : "Dokumen"}
                  </h3>
                  {docs.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Belum ada dokumen.</p>
                  ) : (
                    <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
                      {docs.map((d) => (
                        <li key={d.id} className="flex items-center gap-3 px-3 py-2">
                          <FileText aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                          <span className="flex min-w-0 flex-1 flex-col gap-1">
                            <span className="text-sm font-medium">{KYC_DOCUMENT_LABEL[d.document_type]}</span>
                            <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                              <EnumBadge meta={KYC_DOCUMENT_STATUS_META[d.status]} />
                              {formatTanggalJam(d.uploaded_at)}
                            </span>
                          </span>
                          {d.signed_url ? (
                            <Button asChild variant="ghost" size="sm">
                              <a href={d.signed_url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
                                Buka
                                <ExternalLink aria-hidden />
                                <span className="sr-only">{` ${KYC_DOCUMENT_LABEL[d.document_type]} di tab baru`}</span>
                              </a>
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">Berkas tidak bisa dibuka</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {!upgrade && p.missing_documents.length > 0 && (
                    <p className="text-sm font-medium text-destructive">
                      {`Belum lengkap: ${p.missing_documents.map((t) => KYC_DOCUMENT_LABEL[t]).join(", ")}.`}
                    </p>
                  )}
                </section>

                {rejecting && (
                  <ReasonField
                    inputRef={reasonRef}
                    value={reason}
                    onChange={(v) => {
                      setReason(v)
                      if (reasonErr && !reasonError(v)) setReasonErr(null)
                    }}
                    error={reasonErr}
                    disabled={busy}
                    hint="Alasan dikirim ke pemilik lewat email dan notifikasi."
                  />
                )}
              </>
            )}
          </div>
          {p && actionable && (
            <SheetFooter className="border-t border-border sm:flex-row sm:justify-end">
              {!rejecting ? (
                <>
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => setRejecting(true)}>
                    Tolak
                  </Button>
                  <Button size="sm" disabled={busy || !canApprove} onClick={() => askApprove(p)}>
                    {upgrade ? "Setujui" : "Verifikasi"}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      setRejecting(false)
                      setReasonErr(null)
                    }}
                  >
                    Batal
                  </Button>
                  <Button size="sm" disabled={busy} onClick={() => askReject(p)}>
                    Tolak
                  </Button>
                </>
              )}
            </SheetFooter>
          )}
        </SheetContent>
      </Sheet>
      <DecisionDialog decision={decision} onClose={() => setDecision(null)} />
    </>
  )
}
