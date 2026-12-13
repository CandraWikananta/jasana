"use client"

import { Tags } from "lucide-react"
import { useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { EmptyState } from "@/components/shared/empty-state"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { Button } from "@/components/ui/button"
import { FormAlert } from "@/features/auth/components/form-alert"
import { errorView, TableSkeleton } from "@/features/wallet/components/wallet-tables"
import { ACTION_ICON } from "@/lib/action-icons"
import { catalogSubParam, findSubcategory } from "../catalog-rules"
import { useAdminCatalog } from "../queries"
import { DecisionDialog, type PendingDecision } from "./admin-shared"
import { CatalogEditorDialog, useCatalogToggles, type CatalogEditor } from "./catalog-dialogs"
import { CatalogTree, subToggleId } from "./catalog-tree"

/**
 * /admin/katalog (PRD Frontend 4.2). Usulan D418 (R3, merevisi D343): satu tabel bertingkat Kategori →
 * Sub-kategori → Isian dari satu GET /admin/catalog (D342); halaman sub-kategori lama menjadi pengalih ke
 * `?sub=<id>`. Formulir di Dialog (D419), di dalam ResetOnLeave (D263, D284).
 */
export function CatalogAdmin() {
  return (
    <ResetOnLeave>
      <CatalogView />
    </ResetOnLeave>
  )
}

function CatalogView() {
  const { data, error, isPending, refetch } = useAdminCatalog()
  const params = useSearchParams()
  const subParam = catalogSubParam(params)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set())
  const [editor, setEditor] = useState<CatalogEditor | null>(null)
  const [decision, setDecision] = useState<PendingDecision | null>(null)
  const toggles = useCatalogToggles()

  // `?sub=` dibuka sekali per nilai setelah katalog termuat (state turunan saat render, bukan setState di efek).
  const [appliedSub, setAppliedSub] = useState<string | null>(null)
  const [focusSub, setFocusSub] = useState<string | null>(null)
  const target = data && subParam ? findSubcategory(data, subParam) : null
  if (data && subParam && subParam !== appliedSub) {
    setAppliedSub(subParam)
    if (target) {
      setExpanded((prev) => new Set([...prev, target.category.id, target.subcategory.id]))
      setFocusSub(target.subcategory.id)
    }
  }

  useEffect(() => {
    if (!focusSub) return
    const button = document.getElementById(subToggleId(focusSub))
    button?.focus()
    button?.scrollIntoView({ block: "center" })
  }, [focusSub])

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-h1 font-bold text-balance">Katalog</h1>
          <p className="text-sm text-muted-foreground">Kategori, sub-kategori, dan isian yang dipakai formulir jasa, formulir pesan, dan pencarian.</p>
        </div>
        <Button variant="outline" size="sm" icon={ACTION_ICON.tambah} onClick={() => setEditor({ kind: "category", category: null })}>
          Tambah kategori
        </Button>
      </div>
      {data && subParam && !target && (
        <FormAlert tone="info" title="Sub-kategori tidak ditemukan">
          Tautannya mungkin salah atau sub-kategorinya sudah tidak ada. Berikut seluruh katalog.
        </FormAlert>
      )}
      {isPending ? (
        <TableSkeleton label="Memuat katalog" columns={6} />
      ) : !data ? (
        errorView(error, () => void refetch())
      ) : data.length === 0 ? (
        <EmptyState icon={Tags} title="Katalog masih kosong" description="Tambahkan kategori pertama untuk mulai menyusun jenis jasa." className="rounded-lg border border-dashed border-border" />
      ) : (
        <CatalogTree
          tree={data}
          expanded={expanded}
          onToggle={toggle}
          actions={{
            editCategory: (category) => setEditor({ kind: "category", category }),
            toggleCategory: (category) => setDecision(toggles.category(category)),
            addSubcategory: (category) => setEditor({ kind: "subcategory", category, subcategory: null }),
            editSubcategory: (category, subcategory) => setEditor({ kind: "subcategory", category, subcategory }),
            toggleSubcategory: (category, sub) => setDecision(toggles.subcategory(category, sub)),
            addAttribute: (sub) => setEditor({ kind: "attribute", sub, attribute: null }),
            editAttribute: (sub, attribute) => setEditor({ kind: "attribute", sub, attribute }),
            toggleAttribute: (sub, attribute) => {
              const next = toggles.attribute(sub, attribute)
              if (next) setDecision(next)
            },
          }}
        />
      )}
      <CatalogEditorDialog editor={editor} onClose={() => setEditor(null)} />
      <DecisionDialog decision={decision} onClose={() => setDecision(null)} />
    </div>
  )
}
