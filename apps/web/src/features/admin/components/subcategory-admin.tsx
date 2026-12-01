"use client"

import { ChevronLeft, ListTree } from "lucide-react"
import Link from "next/link"
import { useId, useState } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/shared/empty-state"
import { MoneyText } from "@/components/shared/money-text"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { EnumBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { errorView, TableSkeleton } from "@/features/wallet/components/wallet-tables"
import { ATTRIBUTE_ROLE_LABEL, ATTRIBUTE_TYPE_LABEL, PRICING_MODE_LABEL } from "@/lib/enum-labels"
import { formatDurasi } from "@/lib/format"
import type { AdminCategory, AdminSubcategory, Attribute } from "@/types/api/catalog"
import { isTimedAttribute, otherActiveTimed } from "../catalog-rules"
import { useAdminCatalog, useSaveAttribute, useSaveSubcategory } from "../queries"
import { DecisionDialog, DetailRow, type PendingDecision } from "./admin-shared"
import { AttributeForm } from "./attribute-form"
import { activeCount, CatalogEditorSheet, statusMeta } from "./catalog-admin"
import { FormSheet } from "./catalog-forms"

/** /admin/katalog/[id]: sub-kategori dan isiannya (W7b, sub-route di luar PRD 4.2). */
export function SubcategoryAdmin({ id }: { id: string }) {
  return (
    <ResetOnLeave>
      <SubcategoryView id={id} />
    </ResetOnLeave>
  )
}

const backLink = (
  <Button asChild variant="ghost" className="-ml-3 self-start">
    <Link href="/admin/katalog">
      <ChevronLeft aria-hidden />
      Katalog
    </Link>
  </Button>
)

function SubcategoryView({ id }: { id: string }) {
  const { data, error, isPending, refetch } = useAdminCatalog()
  if (isPending)
    return (
      <div className="flex w-full flex-col gap-6">
        {backLink}
        <TableSkeleton label="Memuat sub-kategori" columns={6} />
      </div>
    )
  if (!data) return errorView(error, () => void refetch())
  const category = data.find((c) => c.subcategories.some((s) => s.id === id))
  const sub = category?.subcategories.find((s) => s.id === id)
  if (!category || !sub)
    return (
      <EmptyState
        icon={ListTree}
        title="Sub-kategori tidak ditemukan"
        description="Tautannya mungkin salah atau sub-kategorinya sudah tidak ada."
        action={
          <Button asChild variant="outline">
            <Link href="/admin/katalog">Ke katalog</Link>
          </Button>
        }
      />
    )
  return <SubcategoryLoaded category={category} sub={sub} />
}

function SubcategoryLoaded({ category, sub }: { category: AdminCategory; sub: AdminSubcategory }) {
  const [editingSub, setEditingSub] = useState(false)
  // undefined: Sheet tertutup, null: isian baru.
  const [attribute, setAttribute] = useState<Attribute | null | undefined>(undefined)
  const [decision, setDecision] = useState<PendingDecision | null>(null)
  const saveSub = useSaveSubcategory()
  const headingId = useId()
  const active = activeCount(sub)

  const askToggleSub = () =>
    setDecision(
      sub.is_active
        ? {
            title: `Nonaktifkan ${sub.name}?`,
            description: <p>Jasa di sub-kategori ini tidak tampil di pencarian, dan penyedia tidak bisa membuat jasa baru di dalamnya.</p>,
            confirmLabel: "Nonaktifkan",
            pendingLabel: "Menonaktifkan…",
            destructive: true,
            run: async () => {
              await saveSub.mutateAsync([sub.id, { is_active: false }])
              toast.success("Sub-kategori dinonaktifkan")
            },
          }
        : {
            title: `Aktifkan ${sub.name}?`,
            description: (
              <>
                <p>Sub-kategori tampil di katalog, dan penyedia bisa membuat jasa di dalamnya.</p>
                {active === 0 && <p>Belum ada isian aktif. Lengkapi isiannya dulu supaya formulir jasa dan filter pencarian tidak kosong (D88).</p>}
                {!category.is_active && <p>{`Kategori ${category.name} masih nonaktif, jadi sub-kategori ini belum tampil sampai kategorinya diaktifkan.`}</p>}
              </>
            ),
            confirmLabel: "Aktifkan",
            pendingLabel: "Mengaktifkan…",
            run: async () => {
              await saveSub.mutateAsync([sub.id, { is_active: true }])
              toast.success("Sub-kategori diaktifkan")
            },
          },
    )

  const price =
    sub.suggested_price_min == null && sub.suggested_price_max == null ? (
      "Belum diisi"
    ) : (
      <>
        {sub.suggested_price_min == null ? "…" : <MoneyText amount={sub.suggested_price_min} />} sampai{" "}
        {sub.suggested_price_max == null ? "…" : <MoneyText amount={sub.suggested_price_max} />}
      </>
    )

  return (
    <div className="flex w-full flex-col gap-6">
      <header className="flex flex-col gap-3">
        {backLink}
        <p className="text-sm text-muted-foreground">{category.name}</p>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-h1 font-bold text-balance break-words">{sub.name}</h1>
          <EnumBadge meta={statusMeta(sub.is_active)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setEditingSub(true)}>
            Ubah sub-kategori
          </Button>
          <Button variant="outline" size="sm" onClick={askToggleSub}>
            {sub.is_active ? "Nonaktifkan" : "Aktifkan"}
          </Button>
        </div>
      </header>

      <dl className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-3 sm:p-5">
        <DetailRow label="Slug">
          <span translate="no">{sub.slug}</span>
        </DetailRow>
        <DetailRow label="Kisaran harga saran">{price}</DetailRow>
        <DetailRow label="Durasi perkiraan">{sub.estimated_duration_minutes == null ? "Belum diisi" : formatDurasi(sub.estimated_duration_minutes)}</DetailRow>
        {sub.description && (
          <div className="sm:col-span-3">
            <DetailRow label="Deskripsi">{sub.description}</DetailRow>
          </div>
        )}
      </dl>

      <section aria-labelledby={headingId} className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 id={headingId} className="text-h2 font-semibold">
              Isian
            </h2>
            <p className="text-sm text-muted-foreground">Spesifikasi diisi penyedia di formulir jasa. Pilihan dipilih pelanggan saat memesan dan bisa menambah harga.</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setAttribute(null)}>
            Tambah isian
          </Button>
        </div>
        {sub.attributes.length === 0 ? (
          <EmptyState
            icon={ListTree}
            title="Belum ada isian"
            description="Tambahkan spesifikasi dan pilihan sebelum sub-kategori ini diaktifkan."
            className="rounded-lg border border-dashed border-border"
          />
        ) : (
          <Table label={`Isian ${sub.name}`}>
            <TableHeader>
              <TableRow>
                <TableHead>Isian</TableHead>
                <TableHead>Peran</TableHead>
                <TableHead>Tipe</TableHead>
                <TableHead>Harga</TableHead>
                <TableHead>Wajib</TableHead>
                <TableHead>Durasi</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Aksi</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sub.attributes.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-medium">{a.label}</span>
                      <span translate="no" className="font-mono text-xs text-muted-foreground">
                        {a.attribute_key}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>{ATTRIBUTE_ROLE_LABEL[a.attribute_role]}</TableCell>
                  <TableCell>{ATTRIBUTE_TYPE_LABEL[a.data_type]}</TableCell>
                  <TableCell>{PRICING_MODE_LABEL[a.pricing_mode]}</TableCell>
                  <TableCell>{a.is_required ? "Ya" : "Tidak"}</TableCell>
                  <TableCell>{isTimedAttribute(a) ? "Ya" : "Tidak"}</TableCell>
                  <TableCell>
                    <EnumBadge meta={statusMeta(a.is_active)} />
                  </TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" onClick={() => setAttribute(a)}>
                      Ubah<span className="sr-only">{` ${a.label}`}</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <CatalogEditorSheet editor={editingSub ? { kind: "subcategory", category, subcategory: sub } : null} onClose={() => setEditingSub(false)} />
      <AttributeSheet sub={sub} attribute={attribute} onClose={() => setAttribute(undefined)} onDecide={setDecision} />
      <DecisionDialog decision={decision} onClose={() => setDecision(null)} />
    </div>
  )
}

function AttributeSheet({
  sub,
  attribute,
  onClose,
  onDecide,
}: {
  sub: AdminSubcategory
  attribute: Attribute | null | undefined
  onClose: () => void
  onDecide: (d: PendingDecision) => void
}) {
  const formId = useId()
  const save = useSaveAttribute()
  const [serverError, setServerError] = useState<unknown>(null)

  function close() {
    setServerError(null)
    onClose()
  }

  if (attribute === undefined) return <Sheet open={false} />
  const a = attribute

  function askToggle() {
    if (!a) return
    const conflict = !a.is_active && isTimedAttribute(a) ? otherActiveTimed(sub.attributes, a.id) : null
    if (conflict) {
      toast.error(`Nonaktifkan dulu ${conflict.label}. Satu sub-kategori hanya boleh punya satu isian berdurasi yang aktif (D103).`)
      return
    }
    onDecide(
      a.is_active
        ? {
            title: `Nonaktifkan ${a.label}?`,
            description: (
              <p>Isian ini tidak tampil lagi di formulir jasa, formulir pesan, dan filter. Nilai yang sudah tersimpan di jasa tidak dihapus (D67).</p>
            ),
            confirmLabel: "Nonaktifkan",
            pendingLabel: "Menonaktifkan…",
            destructive: true,
            run: async () => {
              await save.mutateAsync([sub.id, a.id, { is_active: false }])
              toast.success("Isian dinonaktifkan")
              close()
            },
          }
        : {
            title: `Aktifkan ${a.label}?`,
            description: (
              <>
                <p>Isian tampil lagi di formulir jasa dan formulir pesan.</p>
                {a.is_required && <p>Isian ini wajib, jadi jasa yang belum punya nilainya ditandai perlu diperbarui (D67).</p>}
              </>
            ),
            confirmLabel: "Aktifkan",
            pendingLabel: "Mengaktifkan…",
            run: async () => {
              await save.mutateAsync([sub.id, a.id, { is_active: true }])
              toast.success("Isian diaktifkan")
              close()
            },
          },
    )
  }

  async function submit(body: Record<string, unknown>) {
    setServerError(null)
    try {
      await save.mutateAsync([sub.id, a?.id ?? null, body])
      toast.success(a ? "Isian disimpan" : "Isian ditambahkan")
      close()
    } catch (err) {
      setServerError(err)
    }
  }

  return (
    <FormSheet
      open
      title={a ? `Ubah ${a.label}` : "Tambah isian"}
      description={a ? <EnumBadge meta={statusMeta(a.is_active)} /> : `Di ${sub.name}.`}
      formId={formId}
      submitLabel={a ? "Simpan" : "Tambah isian"}
      pendingLabel="Menyimpan…"
      pending={save.isPending}
      onClose={close}
      footerStart={
        a && (
          <Button variant="ghost" size="sm" className="mr-auto" disabled={save.isPending} onClick={askToggle}>
            {a.is_active ? "Nonaktifkan isian" : "Aktifkan isian"}
          </Button>
        )
      }
    >
      <AttributeForm
        key={a?.id ?? "baru"}
        formId={formId}
        attribute={a}
        siblings={sub.attributes}
        serverError={serverError}
        onValid={(body) => void submit(body)}
      />
    </FormSheet>
  )
}
