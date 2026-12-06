"use client"

import { Lightbulb, Plus } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { EmptyState } from "@/components/shared/empty-state"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { EnumBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import { Pagination } from "@/components/ui/pagination"
import { Sheet, SheetContent } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { errorView } from "@/features/wallet/components/wallet-tables"
import { TAXONOMY_REQUEST_STATUS_META, TAXONOMY_REQUEST_TYPE_LABEL } from "@/lib/enum-labels"
import { formatTanggal } from "@/lib/time"
import type { TaxonomyRequest } from "@/types/api/admin"
import { TAXONOMY_MINE_PAGE_SIZE } from "../api"
import { useAttributeLabels, useMyTaxonomyRequests } from "../queries"
import { parsePrefill } from "../schemas"
import { ProposalForm } from "./proposal-form"

/** Query prefill yang dihapus saat Sheet ditutup (usulan D368). */
const PREFILL_KEYS = ["jenis", "kategori", "sub", "isian"]

/** /usaha/usulan (PRD Frontend 4.2, D74, W4c). Formulir di Sheet dibuang saat halaman ditinggal (D263, D284). */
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
  // null = belum disentuh pengguna: Sheet terbuka sendiri kalau datang dari tautan editor jasa.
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
        <Button className="self-start sm:self-auto" onClick={() => setOpen(true)}>
          <Plus aria-hidden />
          Buat usulan
        </Button>
      </header>

      <section aria-labelledby="judul-usulanku" className="flex flex-col gap-4">
        <h2 id="judul-usulanku" className="text-h3 font-semibold">
          Usulan yang sudah dikirim
        </h2>
        <MyProposals page={page} pageHref={(p) => href({ page: p })} onCreate={() => setOpen(true)} />
      </section>

      <Sheet open={isOpen} onOpenChange={(next) => (next ? setOpen(true) : close(false))}>
        <SheetContent className="w-full sm:max-w-xl">
          {isOpen && <ProposalForm prefill={open === true ? null : prefill} onCancel={() => close(false)} onSubmitted={() => close(true)} />}
        </SheetContent>
      </Sheet>
    </div>
  )
}

function MyProposals({ page, pageHref, onCreate }: { page: number; pageHref: (page: number) => string; onCreate: () => void }) {
  const { data, error, isPending, refetch } = useMyTaxonomyRequests(page)
  const rows = data?.data ?? []
  const labels = useAttributeLabels(rows.filter((r) => r.attribute_key && r.subcategory).map((r) => r.subcategory!.id))

  if (isPending) return <ListSkeleton />
  if (!data) return errorView(error, () => void refetch())
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Lightbulb}
        title="Belum ada usulan"
        description="Kalau jenis jasamu, hal yang perlu ditanyakan ke pelanggan, atau nilai pilihan yang kamu layani belum ada, usulkan di sini."
        className="rounded-lg border border-dashed border-border"
        action={
          <Button variant="outline" onClick={onCreate}>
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
            <ProposalRow request={r} attributeLabel={r.subcategory && r.attribute_key ? labels.get(`${r.subcategory.id}:${r.attribute_key}`) : undefined} />
          </li>
        ))}
      </ul>
      <Pagination page={page} totalPages={totalPages} href={pageHref} />
    </>
  )
}

/**
 * Kunci isian sebagai kata biasa (`paket_uji` jadi "Paket uji") kalau labelnya tidak terbaca: isian publik hanya bisa
 * dibaca selama sub-kategorinya aktif. shortcut: label asli butuh `attribute_label` di DTO usulan (usulan hutang H232).
 */
function keyAsWords(key: string | null): string {
  if (!key) return "–"
  const words = key.replace(/_/g, " ").trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Konteks usulan dalam kata-kata penyedia. */
function contextLine(r: TaxonomyRequest, attributeLabel: string | undefined): string | null {
  switch (r.request_type) {
    case "NEW_SUBCATEGORY":
      return r.category ? `Di kategori ${r.category.name}` : null
    case "NEW_ATTRIBUTE":
      return r.subcategory ? `Untuk ${r.subcategory.name}` : null
    case "NEW_ATTRIBUTE_OPTION":
      return `Untuk isian ${attributeLabel ?? keyAsWords(r.attribute_key)}${r.subcategory ? ` di ${r.subcategory.name}` : ""}`
  }
}

function ProposalRow({ request: r, attributeLabel }: { request: TaxonomyRequest; attributeLabel: string | undefined }) {
  const context = contextLine(r, attributeLabel)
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
