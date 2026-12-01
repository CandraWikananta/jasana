"use client"

import { Tags } from "lucide-react"
import Link from "next/link"
import { useId, useState } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/shared/empty-state"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { EnumBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { errorView, TableSkeleton } from "@/features/wallet/components/wallet-tables"
import { CATALOG_STATUS_META } from "@/lib/enum-labels"
import { formatAngka } from "@/lib/format"
import type { AdminCategory, AdminSubcategory, Category, Subcategory } from "@/types/api/catalog"
import { useAdminCatalog, useSaveCategory, useSaveSubcategory } from "../queries"
import { DecisionDialog, type PendingDecision } from "./admin-shared"
import { CategoryForm, FormSheet, SubcategoryForm } from "./catalog-forms"

export const statusMeta = (active: boolean) => CATALOG_STATUS_META[active ? "ACTIVE" : "INACTIVE"]
export const activeCount = (sub: AdminSubcategory) => sub.attributes.filter((a) => a.is_active).length

type Editor = { kind: "category"; category: Category | null } | { kind: "subcategory"; category: Category; subcategory: Subcategory | null }

/** /admin/katalog (PRD Frontend 4.2, W7b). Sheet formulir di dalam ResetOnLeave (D263, D284). */
export function CatalogAdmin() {
  return (
    <ResetOnLeave>
      <CatalogView />
    </ResetOnLeave>
  )
}

function CatalogView() {
  const { data, error, isPending, refetch } = useAdminCatalog()
  const [editor, setEditor] = useState<Editor | null>(null)
  const [decision, setDecision] = useState<PendingDecision | null>(null)
  const saveCategory = useSaveCategory()

  const askToggle = (c: AdminCategory) =>
    setDecision(
      c.is_active
        ? {
            title: `Nonaktifkan kategori ${c.name}?`,
            description: (
              <p>Kategori ini beserta seluruh sub-kategorinya tidak tampil di katalog dan pencarian, dan penyedia tidak bisa membuat jasa baru di dalamnya.</p>
            ),
            confirmLabel: "Nonaktifkan",
            pendingLabel: "Menonaktifkan…",
            destructive: true,
            run: async () => {
              await saveCategory.mutateAsync([c.id, { is_active: false }])
              toast.success("Kategori dinonaktifkan")
            },
          }
        : {
            title: `Aktifkan kategori ${c.name}?`,
            description: (
              <>
                <p>Kategori tampil di katalog publik bersama sub-kategorinya yang aktif.</p>
                {!c.subcategories.some((s) => s.is_active) && <p>Belum ada sub-kategori aktif, jadi kategori ini akan tampil kosong.</p>}
              </>
            ),
            confirmLabel: "Aktifkan",
            pendingLabel: "Mengaktifkan…",
            run: async () => {
              await saveCategory.mutateAsync([c.id, { is_active: true }])
              toast.success("Kategori diaktifkan")
            },
          },
    )

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-h1 font-bold text-balance">Katalog</h1>
          <p className="text-sm text-muted-foreground">Kategori, sub-kategori, dan isian yang dipakai formulir jasa, formulir pesan, dan pencarian.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setEditor({ kind: "category", category: null })}>
          Tambah kategori
        </Button>
      </div>
      {isPending ? (
        <TableSkeleton label="Memuat katalog" columns={5} />
      ) : !data ? (
        errorView(error, () => void refetch())
      ) : data.length === 0 ? (
        <EmptyState icon={Tags} title="Katalog masih kosong" description="Tambahkan kategori pertama untuk mulai menyusun jenis jasa." className="rounded-lg border border-dashed border-border" />
      ) : (
        data.map((c) => (
          <CategorySection
            key={c.id}
            category={c}
            onEdit={() => setEditor({ kind: "category", category: c })}
            onAddSub={() => setEditor({ kind: "subcategory", category: c, subcategory: null })}
            onToggle={() => askToggle(c)}
          />
        ))
      )}
      <CatalogEditorSheet editor={editor} onClose={() => setEditor(null)} />
      <DecisionDialog decision={decision} onClose={() => setDecision(null)} />
    </div>
  )
}

function CategorySection({
  category: c,
  onEdit,
  onAddSub,
  onToggle,
}: {
  category: AdminCategory
  onEdit: () => void
  onAddSub: () => void
  onToggle: () => void
}) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={headingId} className="text-h3 font-semibold">
              {c.name}
            </h2>
            <EnumBadge meta={statusMeta(c.is_active)} />
          </div>
          <p className="text-sm text-muted-foreground">
            <span translate="no">{c.slug}</span> · {formatAngka(c.subcategories.length)} sub-kategori
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" onClick={onEdit}>
            Ubah<span className="sr-only">{` kategori ${c.name}`}</span>
          </Button>
          <Button variant="ghost" size="sm" onClick={onToggle}>
            {c.is_active ? "Nonaktifkan" : "Aktifkan"}
            <span className="sr-only">{` kategori ${c.name}`}</span>
          </Button>
          <Button variant="outline" size="sm" onClick={onAddSub}>
            Tambah sub-kategori<span className="sr-only">{` di ${c.name}`}</span>
          </Button>
        </div>
      </div>
      {c.subcategories.length === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada sub-kategori.</p>
      ) : (
        <Table label={`Sub-kategori ${c.name}`} className="min-w-2xl table-fixed">
          <TableHeader>
            <TableRow>
              {/* Lebar kolom sama di setiap kategori, supaya tabel antar-bagian sejajar. */}
              <TableHead className="w-1/3">Sub-kategori</TableHead>
              <TableHead className="w-1/4">Slug</TableHead>
              <TableHead numeric className="w-28">Isian aktif</TableHead>
              <TableHead className="w-32">Status</TableHead>
              <TableHead className="w-28">
                <span className="sr-only">Aksi</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {c.subcategories.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="font-medium whitespace-normal break-words">{s.name}</TableCell>
                <TableCell className="whitespace-normal break-words">
                  <span translate="no" className="text-muted-foreground">
                    {s.slug}
                  </span>
                </TableCell>
                <TableCell numeric>
                  {formatAngka(activeCount(s))} dari {formatAngka(s.attributes.length)}
                </TableCell>
                <TableCell>
                  <EnumBadge meta={statusMeta(s.is_active)} />
                </TableCell>
                <TableCell>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/admin/katalog/${s.id}`}>
                      Kelola<span className="sr-only">{` ${s.name}`}</span>
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  )
}

/** Sheet tambah atau ubah kategori dan sub-kategori. Dipakai juga halaman kelola sub-kategori. */
export function CatalogEditorSheet({ editor, onClose }: { editor: Editor | null; onClose: () => void }) {
  const formId = useId()
  const saveCategory = useSaveCategory()
  const saveSubcategory = useSaveSubcategory()
  const [serverError, setServerError] = useState<unknown>(null)
  const pending = saveCategory.isPending || saveSubcategory.isPending

  function close() {
    setServerError(null)
    onClose()
  }

  async function save(run: () => Promise<unknown>, message: string) {
    setServerError(null)
    try {
      await run()
      toast.success(message)
      close()
    } catch (err) {
      setServerError(err)
    }
  }

  if (!editor) return <Sheet open={false} />

  if (editor.kind === "category") {
    const { category } = editor
    return (
      <FormSheet
        open
        title={category ? `Ubah kategori ${category.name}` : "Tambah kategori"}
        description={category ? undefined : "Kategori baru dibuat nonaktif. Aktifkan setelah sub-kategorinya siap."}
        formId={formId}
        submitLabel={category ? "Simpan" : "Tambah kategori"}
        pendingLabel="Menyimpan…"
        pending={pending}
        onClose={close}
      >
        <CategoryForm
          key={category?.id ?? "baru"}
          formId={formId}
          category={category}
          serverError={serverError}
          onValid={(body) =>
            void save(() => saveCategory.mutateAsync([category?.id ?? null, body]), category ? "Kategori disimpan" : "Kategori ditambahkan")
          }
        />
      </FormSheet>
    )
  }

  const { category, subcategory } = editor
  return (
    <FormSheet
      open
      title={subcategory ? `Ubah ${subcategory.name}` : `Tambah sub-kategori di ${category.name}`}
      description={subcategory ? undefined : "Sub-kategori baru dibuat nonaktif. Lengkapi isiannya dulu, lalu aktifkan (D88)."}
      formId={formId}
      submitLabel={subcategory ? "Simpan" : "Tambah sub-kategori"}
      pendingLabel="Menyimpan…"
      pending={pending}
      onClose={close}
    >
      <SubcategoryForm
        key={subcategory?.id ?? `baru-${category.id}`}
        formId={formId}
        initial={subcategory}
        editing={subcategory !== null}
        serverError={serverError}
        onValid={(body) =>
          void save(
            () =>
              saveSubcategory.mutateAsync(
                subcategory ? [subcategory.id, body] : [null, { ...body, category_id: category.id, is_active: false }],
              ),
            subcategory ? "Sub-kategori disimpan" : "Sub-kategori ditambahkan",
          )
        }
      />
    </FormSheet>
  )
}
