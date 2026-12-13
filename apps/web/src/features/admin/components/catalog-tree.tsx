"use client"

import { ChevronRight, Ellipsis, type LucideIcon } from "lucide-react"
import { Fragment, useRef } from "react"
import { EnumBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ACTION_ICON } from "@/lib/action-icons"
import { ATTRIBUTE_ROLE_LABEL, ATTRIBUTE_TYPE_LABEL, PRICING_MODE_LABEL } from "@/lib/enum-labels"
import { formatAngka, formatDurasi, formatRupiah } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { AdminCategory, AdminSubcategory, Attribute } from "@/types/api/catalog"
import { isTimedAttribute } from "../catalog-rules"
import { activeCount, statusMeta } from "./catalog-dialogs"

// Tabel bertingkat katalog (usulan D418): Kategori → Sub-kategori → Isian, maksimal tiga tingkat. Pilihan milik
// isian tampil sebagai chip di baris isian, bukan tingkat keempat. Baris anak dirender hanya saat induknya dibuka.

export interface CatalogTreeActions {
  editCategory: (c: AdminCategory) => void
  toggleCategory: (c: AdminCategory) => void
  addSubcategory: (c: AdminCategory) => void
  editSubcategory: (c: AdminCategory, s: AdminSubcategory) => void
  toggleSubcategory: (c: AdminCategory, s: AdminSubcategory) => void
  addAttribute: (s: AdminSubcategory) => void
  editAttribute: (s: AdminSubcategory, a: Attribute) => void
  toggleAttribute: (s: AdminSubcategory, a: Attribute) => void
}

/** Id tombol buka baris sub-kategori, dipakai `?sub=` untuk memindah fokus. */
export const subToggleId = (subId: string) => `katalog-sub-${subId}`

export function CatalogTree({
  tree,
  expanded,
  onToggle,
  actions,
}: {
  tree: AdminCategory[]
  expanded: ReadonlySet<string>
  onToggle: (id: string) => void
  actions: CatalogTreeActions
}) {
  return (
    <Table label="Katalog" className="min-w-4xl">
      <TableHeader>
        <TableRow>
          <TableHead className="w-52 min-w-52">Nama</TableHead>
          <TableHead className="min-w-52">Rincian</TableHead>
          <TableHead>Isi</TableHead>
          <TableHead numeric className="w-20">
            Urutan
          </TableHead>
          <TableHead>Status</TableHead>
          <TableHead>
            <span className="sr-only">Aksi</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {tree.map((c) => {
          const open = expanded.has(c.id)
          return (
            <Fragment key={c.id}>
              <TableRow className="bg-muted/40">
                <TableCell className="whitespace-normal">
                  <Toggle id={`katalog-kategori-${c.id}`} name={c.name} level="kategori" open={open} onClick={() => onToggle(c.id)} />
                </TableCell>
                <TableCell className="whitespace-normal">
                  <Slug value={c.slug} />
                </TableCell>
                <TableCell>{`${formatAngka(c.subcategories.length)} sub-kategori`}</TableCell>
                <TableCell numeric>{formatAngka(c.display_order)}</TableCell>
                <TableCell>
                  <EnumBadge meta={statusMeta(c.is_active)} />
                </TableCell>
                <TableCell>
                  <RowMenu
                    label={`Aksi kategori ${c.name}`}
                    items={[
                      { label: "Ubah", icon: ACTION_ICON.ubah, run: () => actions.editCategory(c) },
                      c.is_active
                        ? { label: "Nonaktifkan", icon: ACTION_ICON.nonaktifkan, run: () => actions.toggleCategory(c) }
                        : { label: "Aktifkan", icon: ACTION_ICON.aktifkan, run: () => actions.toggleCategory(c) },
                      { label: "Tambah sub-kategori", icon: ACTION_ICON.tambah, run: () => actions.addSubcategory(c) },
                    ]}
                  />
                </TableCell>
              </TableRow>
              {open &&
                (c.subcategories.length === 0 ? (
                  <EmptyChild level={1} text="Belum ada sub-kategori." actionLabel="Tambah sub-kategori" context={c.name} onAdd={() => actions.addSubcategory(c)} />
                ) : (
                  c.subcategories.map((s) => <SubcategoryRows key={s.id} category={c} sub={s} open={expanded.has(s.id)} onToggle={onToggle} actions={actions} />)
                ))}
            </Fragment>
          )
        })}
      </TableBody>
    </Table>
  )
}

function SubcategoryRows({
  category: c,
  sub: s,
  open,
  onToggle,
  actions,
}: {
  category: AdminCategory
  sub: AdminSubcategory
  open: boolean
  onToggle: (id: string) => void
  actions: CatalogTreeActions
}) {
  const price =
    s.suggested_price_min == null && s.suggested_price_max == null
      ? null
      : `${s.suggested_price_min == null ? "…" : formatRupiah(s.suggested_price_min)} sampai ${s.suggested_price_max == null ? "…" : formatRupiah(s.suggested_price_max)}`
  return (
    <>
      <TableRow>
        <TableCell className="relative whitespace-normal">
          <Indent level={1}>
            <Toggle id={subToggleId(s.id)} name={s.name} level="sub-kategori" open={open} onClick={() => onToggle(s.id)} />
          </Indent>
        </TableCell>
        <TableCell className="whitespace-normal">
          <span className="flex flex-col gap-0.5 text-sm">
            <Slug value={s.slug} />
            <span className="text-muted-foreground tabular-nums">
              {[price ? `Harga saran ${price}` : "Harga saran belum diisi", s.estimated_duration_minutes == null ? null : `Durasi ${formatDurasi(s.estimated_duration_minutes)}`]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </span>
        </TableCell>
        <TableCell className="tabular-nums">{`${formatAngka(activeCount(s))} dari ${formatAngka(s.attributes.length)} isian aktif`}</TableCell>
        <TableCell numeric>{formatAngka(s.display_order)}</TableCell>
        <TableCell>
          <EnumBadge meta={statusMeta(s.is_active)} />
        </TableCell>
        <TableCell>
          <RowMenu
            label={`Aksi sub-kategori ${s.name}`}
            items={[
              { label: "Ubah", icon: ACTION_ICON.ubah, run: () => actions.editSubcategory(c, s) },
              s.is_active
                ? { label: "Nonaktifkan", icon: ACTION_ICON.nonaktifkan, run: () => actions.toggleSubcategory(c, s) }
                : { label: "Aktifkan", icon: ACTION_ICON.aktifkan, run: () => actions.toggleSubcategory(c, s) },
              { label: "Tambah isian", icon: ACTION_ICON.tambah, run: () => actions.addAttribute(s) },
            ]}
          />
        </TableCell>
      </TableRow>
      {open &&
        (s.attributes.length === 0 ? (
          <EmptyChild level={2} text="Belum ada isian. Tambahkan spesifikasi dan pilihan sebelum sub-kategori ini diaktifkan." actionLabel="Tambah isian" context={s.name} onAdd={() => actions.addAttribute(s)} />
        ) : (
          s.attributes.map((a) => <AttributeRow key={a.id} sub={s} attribute={a} actions={actions} />)
        ))}
    </>
  )
}

function AttributeRow({ sub, attribute: a, actions }: { sub: AdminSubcategory; attribute: Attribute; actions: CatalogTreeActions }) {
  const options = a.options ?? []
  const facts = [
    ATTRIBUTE_ROLE_LABEL[a.attribute_role],
    ATTRIBUTE_TYPE_LABEL[a.data_type],
    PRICING_MODE_LABEL[a.pricing_mode],
    a.is_required ? "Wajib" : "Opsional",
    isTimedAttribute(a) ? "Berdurasi" : null,
  ].filter(Boolean)
  return (
    <TableRow>
      <TableCell className="relative whitespace-normal">
        <Indent level={2}>
          <span className="flex min-h-11 flex-col justify-center">
            <span className="font-medium wrap-break-word">{a.label}</span>
            <span translate="no" className="font-mono text-xs break-all text-muted-foreground">
              {a.attribute_key}
            </span>
          </span>
        </Indent>
      </TableCell>
      <TableCell className="whitespace-normal">
        <span className="flex flex-col gap-2">
          <span className="text-sm text-muted-foreground">{facts.join(" · ")}</span>
          {options.length > 0 && (
            <ul aria-label={`Pilihan ${a.label}`} className="flex flex-wrap gap-1.5">
              {options.map((o) => (
                <li
                  key={o.value}
                  className={cn(
                    "rounded-md border px-2 py-0.5 text-xs wrap-break-word",
                    o.is_active ? "border-border bg-card" : "border-border bg-muted text-muted-foreground",
                  )}
                >
                  {o.value}
                  {o.duration_minutes != null && <span className="text-muted-foreground">{` · ${formatDurasi(o.duration_minutes)}`}</span>}
                  {!o.is_active && " (nonaktif)"}
                </li>
              ))}
            </ul>
          )}
        </span>
      </TableCell>
      <TableCell className="tabular-nums">{options.length > 0 ? `${formatAngka(options.length)} pilihan` : <span className="text-muted-foreground">Tanpa pilihan</span>}</TableCell>
      <TableCell numeric>{formatAngka(a.display_order)}</TableCell>
      <TableCell>
        <EnumBadge meta={statusMeta(a.is_active)} />
      </TableCell>
      <TableCell>
        {/* Dua aksi saja, jadi tidak dikumpulkan ke menu (D418). */}
        <span className="flex gap-1">
          <Button variant="ghost" size="sm" icon={ACTION_ICON.ubah} onClick={() => actions.editAttribute(sub, a)}>
            Ubah<span className="sr-only">{` isian ${a.label}`}</span>
          </Button>
          <Button variant="ghost" size="sm" icon={a.is_active ? ACTION_ICON.nonaktifkan : ACTION_ICON.aktifkan} onClick={() => actions.toggleAttribute(sub, a)}>
            {a.is_active ? "Nonaktifkan" : "Aktifkan"}
            <span className="sr-only">{` isian ${a.label}`}</span>
          </Button>
        </span>
      </TableCell>
    </TableRow>
  )
}

/** Tombol buka baris: nama yang terlihat adalah namanya, status buka lewat aria-expanded (bukan label yang berganti). */
function Toggle({ id, name, level, open, onClick }: { id: string; name: string; level: string; open: boolean; onClick: () => void }) {
  return (
    <button
      id={id}
      type="button"
      aria-expanded={open}
      // Diawali nama yang terlihat (label in name), tingkatnya ditambahkan untuk pembaca layar.
      aria-label={`${name}, ${level}`}
      onClick={onClick}
      className="-ml-2 flex min-h-11 items-center gap-2 rounded-md px-2 text-left font-semibold outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
    >
      {/* Tanpa animasi putar: DS 12 tidak memasukkan chevron ke daftar yang boleh bergerak. */}
      <ChevronRight aria-hidden className={cn("size-4 shrink-0 text-muted-foreground", open && "rotate-90")} />
      <span className="wrap-break-word">{name}</span>
    </button>
  )
}

/**
 * Indentasi per tingkat dengan garis penghubung tipis --border, satu garis per tingkat induk, tepat di bawah chevron
 * induknya. Garisnya diposisikan terhadap sel (TableCell relative), jadi tersambung dari baris ke baris.
 */
function Indent({ level, children }: { level: 1 | 2; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "before:absolute before:inset-y-0 before:left-5 before:w-px before:bg-border",
        level === 1 ? "pl-8" : "pl-16 after:absolute after:inset-y-0 after:left-13 after:w-px after:bg-border",
      )}
    >
      {children}
    </div>
  )
}

function Slug({ value }: { value: string }) {
  return (
    <span translate="no" className="text-sm break-all text-muted-foreground">
      {value}
    </span>
  )
}

function EmptyChild({ level, text, actionLabel, context, onAdd }: { level: 1 | 2; text: string; actionLabel: string; context: string; onAdd: () => void }) {
  return (
    <TableRow>
      <TableCell colSpan={6} className="relative whitespace-normal">
        <Indent level={level}>
          <span className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            {text}
            <Button variant="outline" size="sm" icon={ACTION_ICON.tambah} onClick={onAdd}>
              {actionLabel}
              <span className="sr-only">{` di ${context}`}</span>
            </Button>
          </span>
        </Indent>
      </TableCell>
    </TableRow>
  )
}

interface MenuItem {
  label: string
  icon: LucideIcon
  run: () => void
}

/**
 * Menu titik tiga untuk baris dengan lebih dari dua aksi. Dialog dibuka di onCloseAutoFocus, setelah menu benar-
 * benar tertutup dan fokus kembali ke pemicunya: membuka Dialog langsung dari item menu Radix bisa meninggalkan
 * pointer-events: none di body, dan dialog kehilangan pemicu untuk tujuan fokus saat ditutup.
 */
function RowMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const pending = useRef<(() => void) | null>(null)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label}>
          <Ellipsis aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        onCloseAutoFocus={() => {
          const run = pending.current
          pending.current = null
          run?.()
        }}
      >
        {items.map((item) => (
          <DropdownMenuItem key={item.label} onSelect={() => {
              pending.current = item.run
            }}>
            <item.icon aria-hidden />
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
