"use client"

import { Lightbulb } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { EmptyState } from "@/components/shared/empty-state"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { EnumBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import { Pagination } from "@/components/ui/pagination"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { errorView } from "@/features/wallet/components/wallet-tables"
import { ACTION_ICON } from "@/lib/action-icons"
import { TAXONOMY_REQUEST_STATUS_META, TAXONOMY_REQUEST_TYPE_LABEL } from "@/lib/enum-labels"
import { formatTanggal } from "@/lib/time"
import type { TaxonomyRequest } from "@/types/api/admin"
import { TAXONOMY_MINE_PAGE_SIZE } from "../api"
import { useMyTaxonomyRequests } from "../queries"
import { parsePrefill } from "../schemas"
import { ProposalForm } from "./proposal-form"

/** Query prefill yang dihapus saat Dialog ditutup (usulan D368). */
const PREFILL_KEYS = ["jenis", "kategori", "sub", "isian"]

/** /usaha/usulan (PRD Frontend 4.2, D74, W4c). Formulir di Dialog (usulan D440) dibuang saat halaman ditinggal (D263, D284). */
export function ProposalsPage() {
  return (
    <ResetOnLeave>
      <ProposalsContent />
    </ResetOnLeave>
  )
}

function ProposalsContent() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const prefill = parsePrefill(params)
  const n = Number(params.get("halaman"))
  const page = Number.isInteger(n) && n > 0 ? n : 1
  // null = belum disentuh pengguna: Dialog terbuka sendiri kalau datang dari tautan editor jasa.
  const [open, setOpen] = useState<boolean | null>(null)
  const isOpen = open ?? prefill !== null

  function href(next: { page?: number; dropPrefill?: boolean }) {
    const query = new URLSearchParams(params)
    if (next.dropPrefill) PREFILL_KEYS.forEach((k) => query.delete(k))
    if (next.page !== undefined) {
      query.delete("halaman")
      if (next.page > 1) query.set("halaman", String(next.page))
    }
    const text = query.toString()
    return text ? `${pathname}?${text}` : pathname
  }

  function close(submitted: boolean) {
    setOpen(false)
    // Usulan baru ada di halaman 1 (terbaru dulu).
    if (prefill || (submitted && page > 1)) router.replace(href({ dropPrefill: true, page: submitted ? 1 : undefined }), { scroll: false })
  }

  return (
    <div className="flex w-full max-w-3xl flex-col gap-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <h1 className="text-h1 font-bold text-balance">Usulan</h1>
          <p className="max-w-xl text-sm text-muted-foreground text-pretty">
            Jenis jasa, isian, atau nilai pilihan yang belum ada di katalog bisa kamu usulkan ke admin. Paling banyak tiga
            usulan menunggu sekaligus.
          </p>
        </div>
        <Button icon={ACTION_ICON.tambah} className="self-start sm:self-auto" onClick={() => setOpen(true)}>
          Buat usulan
        </Button>
      </header>

      <section aria-labelledby="judul-usulanku" className="flex flex-col gap-4">
        <h2 id="judul-usulanku" className="text-h3 font-semibold">
          Usulan yang sudah dikirim
        </h2>
        <MyProposals page={page} pageHref={(p) => href({ page: p })} onCreate={() => setOpen(true)} />
      </section>

      <Dialog open={isOpen} onOpenChange={(next) => (next ? setOpen(true) : close(false))}>
        {/* Klik di luar tidak menutup: isian usulan bisa panjang. Tutup lewat Batal, X, atau Escape. */}
        <DialogContent className="sm:max-h-dialog sm:max-w-2xl" onInteractOutside={(event) => event.preventDefault()}>
          {isOpen && <ProposalForm prefill={open === true ? null : prefill} onCancel={() => close(false)} onSubmitted={() => close(true)} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function MyProposals({ page, pageHref, onCreate }: { page: number; pageHref: (page: number) => string; onCreate: () => void }) {
  const { data, error, isPending, refetch } = useMyTaxonomyRequests(page)
  const rows = data?.data ?? []

  if (isPending) return <ListSkeleton />
  if (!data) return errorView(error, () => void refetch())
  // Kosong dari total, bukan dari butir halaman ini: halaman di atas jumlah halaman dikoreksi Pagination (D391).
  if ((data.meta?.total ?? rows.length) === 0) {
    return (
      <EmptyState
        icon={Lightbulb}
        title="Belum ada usulan"
        description="Kalau jenis jasamu, hal yang perlu ditanyakan ke pelanggan, atau nilai pilihan yang kamu layani belum ada, usulkan di sini."
        className="rounded-lg border border-dashed border-border"
        action={
          <Button icon={ACTION_ICON.tambah} variant="outline" onClick={onCreate}>
            Buat usulan
          </Button>
        }
      />
    )
  }
  const totalPages = Math.max(1, Math.ceil((data.meta?.total ?? 0) / TAXONOMY_MINE_PAGE_SIZE))
  return (
    <>
      <ul aria-label="Usulan yang sudah dikirim" className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
        {rows.map((r) => (
          <li key={r.id}>
            <ProposalRow request={r} />
          </li>
        ))}
      </ul>
      <Pagination page={page} totalPages={totalPages} href={pageHref} />
    </>
  )
}

/** Kunci isian sebagai kata biasa (`paket_uji` jadi "Paket uji"), cadangan kalau server tidak membawa `attribute_label`. */
function keyAsWords(key: string | null): string {
  if (!key) return "–"
  const words = key.replace(/_/g, " ").trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Konteks usulan dalam kata-kata penyedia. */
function contextLine(r: TaxonomyRequest): string | null {
  switch (r.request_type) {
    case "NEW_SUBCATEGORY":
      return r.category ? `Di kategori ${r.category.name}` : null
    case "NEW_ATTRIBUTE":
      return r.subcategory ? `Untuk ${r.subcategory.name}` : null
    case "NEW_ATTRIBUTE_OPTION":
      // Usulan D384: label dari DTO, tetap ada walau sub-kategori atau isiannya sudah nonaktif (H232).
      return `Untuk isian ${r.attribute_label ?? keyAsWords(r.attribute_key)}${r.subcategory ? ` di ${r.subcategory.name}` : ""}`
  }
}

function ProposalRow({ request: r }: { request: TaxonomyRequest }) {
  const context = contextLine(r)
  return (
    <article aria-label={`${TAXONOMY_REQUEST_TYPE_LABEL[r.request_type]}: ${r.proposed_name}`} className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{TAXONOMY_REQUEST_TYPE_LABEL[r.request_type]}</p>
        <EnumBadge meta={TAXONOMY_REQUEST_STATUS_META[r.status]} />
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="font-semibold break-words">{r.proposed_name}</p>
        {context && <p className="text-sm text-muted-foreground break-words">{context}</p>}
      </div>
      <p className="text-sm text-muted-foreground">
        Dikirim {formatTanggal(r.created_at)}
        {r.reviewed_at && <> · Diputus {formatTanggal(r.reviewed_at)}</>}
      </p>
      {r.status === "APPROVED" && r.request_type === "NEW_SUBCATEGORY" && (
        // D88: sub-kategori hasil persetujuan masih nonaktif sampai admin melengkapi isiannya.
        <p className="text-sm text-pretty">Admin sedang melengkapi isiannya. Jenis jasa ini bisa dipilih di editor jasa setelah diaktifkan.</p>
      )}
      {r.admin_note && (
        <div className="flex flex-col gap-1 rounded-md bg-muted p-3 text-sm">
          <p className="font-medium">Catatan admin</p>
          <p className="whitespace-pre-line break-words text-pretty">{r.admin_note}</p>
        </div>
      )}
    </article>
  )
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Memuat usulan">
      <Skeleton className="h-28 w-full rounded-lg" />
      <Skeleton className="h-28 w-full rounded-lg" />
    </div>
  )
}
