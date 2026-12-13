"use client"

import { useId, useState } from "react"
import { toast } from "sonner"
import { EnumBadge } from "@/components/shared/status-badge"
import { ACTION_ICON } from "@/lib/action-icons"
import { CATALOG_STATUS_META } from "@/lib/enum-labels"
import type { AdminCategory, AdminSubcategory, Attribute, Category, Subcategory } from "@/types/api/catalog"
import { isTimedAttribute, otherActiveTimed } from "../catalog-rules"
import { useSaveAttribute, useSaveCategory, useSaveSubcategory } from "../queries"
import { useRetained, type PendingDecision } from "./admin-shared"
import { AttributeForm } from "./attribute-form"
import { CategoryForm, FormDialog, SubcategoryForm } from "./catalog-forms"

export const statusMeta = (active: boolean) => CATALOG_STATUS_META[active ? "ACTIVE" : "INACTIVE"]
export const activeCount = (sub: AdminSubcategory) => sub.attributes.filter((a) => a.is_active).length

/** Formulir yang sedang dibuka. Satu formulir sekaligus (D263). */
export type CatalogEditor =
  | { kind: "category"; category: Category | null }
  | { kind: "subcategory"; category: Category; subcategory: Subcategory | null }
  | { kind: "attribute"; sub: AdminSubcategory; attribute: Attribute | null }

/**
 * Dialog tambah dan ubah kategori, sub-kategori, dan isian (usulan D419), pengganti Sheet kanan W7b. Isinya
 * formulir yang sama (CategoryForm, SubcategoryForm, AttributeForm dengan editor pilihannya, D343).
 */
export function CatalogEditorDialog({ editor, onClose }: { editor: CatalogEditor | null; onClose: () => void }) {
  const formId = useId()
  const saveCategory = useSaveCategory()
  const saveSubcategory = useSaveSubcategory()
  const saveAttribute = useSaveAttribute()
  const [serverError, setServerError] = useState<unknown>(null)
  // Isi terakhir tetap tampil selama dialog menutup (animasi keluar).
  const shown = useRetained(editor)
  const pending = saveCategory.isPending || saveSubcategory.isPending || saveAttribute.isPending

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

  if (!shown) return null
  const open = editor !== null

  if (shown.kind === "category") {
    const { category } = shown
    return (
      <FormDialog
        open={open}
        title={category ? `Ubah kategori ${category.name}` : "Tambah kategori"}
        description={category ? undefined : "Kategori baru dibuat nonaktif. Aktifkan setelah sub-kategorinya siap."}
        formId={formId}
        submitLabel={category ? "Simpan" : "Tambah kategori"}
        submitIcon={category ? ACTION_ICON.simpan : ACTION_ICON.tambah}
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
      </FormDialog>
    )
  }

  if (shown.kind === "subcategory") {
    const { category, subcategory } = shown
    return (
      <FormDialog
        open={open}
        title={subcategory ? `Ubah ${subcategory.name}` : `Tambah sub-kategori di ${category.name}`}
        description={subcategory ? undefined : "Sub-kategori baru dibuat nonaktif. Lengkapi isiannya dulu, lalu aktifkan (D88)."}
        formId={formId}
        submitLabel={subcategory ? "Simpan" : "Tambah sub-kategori"}
        submitIcon={subcategory ? ACTION_ICON.simpan : ACTION_ICON.tambah}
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
      </FormDialog>
    )
  }

  const { sub, attribute: a } = shown
  return (
    <FormDialog
      open={open}
      size="lg"
      title={a ? `Ubah ${a.label}` : "Tambah isian"}
      description={a ? <EnumBadge meta={statusMeta(a.is_active)} /> : `Di ${sub.name}.`}
      formId={formId}
      submitLabel={a ? "Simpan" : "Tambah isian"}
      submitIcon={a ? ACTION_ICON.simpan : ACTION_ICON.tambah}
      pendingLabel="Menyimpan…"
      pending={pending}
      onClose={close}
    >
      <AttributeForm
        key={a?.id ?? `baru-${sub.id}`}
        formId={formId}
        attribute={a}
        siblings={sub.attributes}
        serverError={serverError}
        onValid={(body) => void save(() => saveAttribute.mutateAsync([sub.id, a?.id ?? null, body]), a ? "Isian disimpan" : "Isian ditambahkan")}
      />
    </FormDialog>
  )
}

/**
 * Konfirmasi aktif dan nonaktif per tingkat (D342, D88, D103, D67), dipindah dari halaman katalog dan halaman
 * sub-kategori lama. Isian berdurasi kedua ditahan sebelum dialog dibuka (D103): hasilnya null dan toast galat.
 */
export function useCatalogToggles() {
  const saveCategory = useSaveCategory()
  const saveSub = useSaveSubcategory()
  const saveAttribute = useSaveAttribute()

  const category = (c: AdminCategory): PendingDecision =>
    c.is_active
      ? {
          title: `Nonaktifkan kategori ${c.name}?`,
          description: <p>Kategori ini beserta seluruh sub-kategorinya tidak tampil di katalog dan pencarian, dan penyedia tidak bisa membuat jasa baru di dalamnya.</p>,
          confirmLabel: "Nonaktifkan",
          pendingLabel: "Menonaktifkan…",
          destructive: true,
          icon: ACTION_ICON.nonaktifkan,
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
          icon: ACTION_ICON.aktifkan,
          run: async () => {
            await saveCategory.mutateAsync([c.id, { is_active: true }])
            toast.success("Kategori diaktifkan")
          },
        }

  const subcategory = (parent: AdminCategory, sub: AdminSubcategory): PendingDecision =>
    sub.is_active
      ? {
          title: `Nonaktifkan ${sub.name}?`,
          description: <p>Jasa di sub-kategori ini tidak tampil di pencarian, dan penyedia tidak bisa membuat jasa baru di dalamnya.</p>,
          confirmLabel: "Nonaktifkan",
          pendingLabel: "Menonaktifkan…",
          destructive: true,
          icon: ACTION_ICON.nonaktifkan,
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
              {activeCount(sub) === 0 && <p>Belum ada isian aktif. Lengkapi isiannya dulu supaya formulir jasa dan filter pencarian tidak kosong (D88).</p>}
              {!parent.is_active && <p>{`Kategori ${parent.name} masih nonaktif, jadi sub-kategori ini belum tampil sampai kategorinya diaktifkan.`}</p>}
            </>
          ),
          confirmLabel: "Aktifkan",
          pendingLabel: "Mengaktifkan…",
          icon: ACTION_ICON.aktifkan,
          run: async () => {
            await saveSub.mutateAsync([sub.id, { is_active: true }])
            toast.success("Sub-kategori diaktifkan")
          },
        }

  const attribute = (sub: AdminSubcategory, a: Attribute): PendingDecision | null => {
    const conflict = !a.is_active && isTimedAttribute(a) ? otherActiveTimed(sub.attributes, a.id) : null
    if (conflict) {
      toast.error(`Nonaktifkan dulu ${conflict.label}. Satu sub-kategori hanya boleh punya satu isian berdurasi yang aktif (D103).`)
      return null
    }
    return a.is_active
      ? {
          title: `Nonaktifkan ${a.label}?`,
          description: <p>Isian ini tidak tampil lagi di formulir jasa, formulir pesan, dan filter. Nilai yang sudah tersimpan di jasa tidak dihapus (D67).</p>,
          confirmLabel: "Nonaktifkan",
          pendingLabel: "Menonaktifkan…",
          destructive: true,
          icon: ACTION_ICON.nonaktifkan,
          run: async () => {
            await saveAttribute.mutateAsync([sub.id, a.id, { is_active: false }])
            toast.success("Isian dinonaktifkan")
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
          icon: ACTION_ICON.aktifkan,
          run: async () => {
            await saveAttribute.mutateAsync([sub.id, a.id, { is_active: true }])
            toast.success("Isian diaktifkan")
          },
        }
  }

  return { category, subcategory, attribute }
}
