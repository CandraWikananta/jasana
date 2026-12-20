"use client"

import Link from "next/link"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { ChoiceList, SELECTED_ROW } from "@/components/shared/choice-list"
import { PriceBreakdown } from "@/components/shared/price-breakdown"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FieldError } from "@/features/auth/components/field-error"
import { FormAlert } from "@/features/auth/components/form-alert"
import { OptionPicker } from "@/features/orders/components/option-picker"
import { proposalHref } from "@/features/taxonomy/schemas"
import { estimateOrderPrice, initialSelection, orderableOptions, type Selection } from "@/features/orders/order-form"
import { amountOf, digitsOnly } from "@/features/wallet/withdrawal"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-error"
import { UNKNOWN_ERROR_MESSAGE } from "@/lib/error-messages"
import { formatDurasi, formatRupiah } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Attribute } from "@/types/api/catalog"
import type { OwnerListing } from "@/types/api/listing"
import { putOptionPrices } from "../api"
import {
  previewPrices,
  priceDraftErrors,
  rowKey,
  samePrices,
  toOptionPricesBody,
  toPriceDraft,
  type PriceGroupDraft,
  type PriceRowDraft,
} from "./option-price-rows"
import { useRegisterSave, useReportDirty } from "./unsaved-guard"

/**
 * Pilihan dan harga (PRD Frontend 5.9 bagian 4, usulan D360). Pemilik mencentang nilai yang dilayani dan
 * mengisi tambahan harganya; PUT option-prices hanya membawa yang dicentang. Durasi nilai (D100) milik admin,
 * hanya ditampilkan.
 */
export function OptionPricesSection({
  listing,
  defs,
  onSaved,
}: {
  listing: OwnerListing
  defs: Attribute[]
  onSaved: (listing: OwnerListing) => Promise<void>
}) {
  const id = useId()
  const initial = useMemo(() => toPriceDraft(defs, listing.option_prices), [defs, listing.option_prices])
  const [groups, setGroups] = useState<PriceGroupDraft[]>(initial.groups)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const formErrorRef = useRef<HTMLDivElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const dirty = !samePrices(initial.groups, groups)
  useReportDirty("pilihan", dirty)
  useRegisterSave("pilihan", () => save())

  useEffect(() => {
    if (formError) formErrorRef.current?.focus()
  }, [formError])

  if (initial.groups.length === 0) {
    return <p className="text-sm text-muted-foreground">Jenis jasa ini tidak punya Pilihan berbayar. Harga dasar berlaku untuk semua pesanan.</p>
  }

  const update = (groupIndex: number, rowIndex: number, change: Partial<PriceRowDraft>) => {
    setGroups((current) =>
      current.map((g, gi) => (gi !== groupIndex ? g : { ...g, rows: g.rows.map((r, ri) => (ri === rowIndex ? { ...r, ...change } : r)) })),
    )
    setErrors((current) => {
      const key = groups[groupIndex]!.def.attribute_key
      const rest = { ...current }
      delete rest[key]
      delete rest[rowKey(key, groups[groupIndex]!.rows[rowIndex]!.option_value)]
      return rest
    })
  }

  /** true kalau tersimpan atau tidak ada yang perlu disimpan; dipakai tombol Simpan dan "Simpan dan lanjut". */
  async function save(): Promise<boolean> {
    setFormError(null)
    const found = priceDraftErrors(groups)
    setErrors(found)
    if (Object.keys(found).length > 0) {
      formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus()
      return false
    }
    if (!dirty) {
      toast("Belum ada perubahan untuk disimpan.")
      return true
    }
    setSaving(true)
    try {
      const body = toOptionPricesBody(groups)
      await onSaved(await putOptionPrices(listing.id, body))
      toast.success("Harga Pilihan disimpan.")
      return true
    } catch (error) {
      if (error instanceof ApiError && error.code === "ATTRIBUTE_VALIDATION_FAILED") {
        const mapped = serverErrors(error, groups)
        setErrors(mapped)
        setFormError(Object.keys(mapped).length > 0 ? "Ada Pilihan yang belum sesuai. Periksa lagi yang ditandai." : error.message)
      } else setFormError(error instanceof ApiError ? error.message : UNKNOWN_ERROR_MESSAGE)
      return false
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <form
        ref={formRef}
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
        noValidate
        aria-label="Pilihan dan harga"
        className="flex flex-col gap-6"
      >
        {formError && (
          <FormAlert tone="destructive" id={`${id}-form`} ref={formErrorRef}>
            {formError}
          </FormAlert>
        )}
        {groups.map((group, gi) => (
          <PriceGroup
            key={group.def.attribute_key}
            group={group}
            subcategoryId={listing.subcategory.id}
            errors={errors}
            onChange={(ri, change) => update(gi, ri, change)}
          />
        ))}
        {initial.retired.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Isian {[...new Set(initial.retired.map((r) => r.label))].join(", ")} sudah dinonaktifkan admin. Harganya tidak
            ditawarkan lagi dan tidak bisa diubah.
          </p>
        )}
        <div className="flex flex-col sm:flex-row">
          <Button icon={ACTION_ICON.simpan} type="submit" size="lg" loading={saving}>
            {saving ? "Menyimpan…" : "Simpan harga Pilihan"}
          </Button>
        </div>
      </form>
      <PricePreview listing={listing} defs={defs} groups={groups} />
    </div>
  )
}

/** 422 dari server: `options.<i>` menunjuk baris di body yang dikirim, `option_prices.<key>` menunjuk isiannya. */
function serverErrors(error: ApiError, groups: PriceGroupDraft[]): Record<string, string> {
  const body = toOptionPricesBody(groups)
  const result: Record<string, string> = {}
  for (const { path } of error.details) {
    const row = /^options\.(\d+)/.exec(path)
    const sent = row ? body[Number(row[1])] : undefined
    if (sent) result[rowKey(sent.attribute_key, sent.option_value)] ??= "Nilai ini tidak bisa ditawarkan. Muat ulang halaman."
    const group = /^option_prices\.(.+)$/.exec(path)
    if (group) result[group[1]!] ??= "Tawarkan minimal satu nilai."
  }
  return result
}

function PriceGroup({
  group: { def, rows },
  subcategoryId,
  errors,
  onChange,
}: {
  group: PriceGroupDraft
  subcategoryId: string
  errors: Record<string, string>
  onChange: (rowIndex: number, change: Partial<PriceRowDraft>) => void
}) {
  const id = useId()
  const groupError = errors[def.attribute_key]
  const single = def.data_type === "BOOLEAN" || def.data_type === "NUMBER"
  return (
    <fieldset aria-describedby={groupError ? `${id}-error` : undefined} className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 flex items-baseline gap-2 text-base font-semibold">
        {def.label}
        <span className="text-sm font-normal text-muted-foreground">{def.is_required ? "Wajib ditawarkan" : "Opsional"}</span>
      </legend>
      <ChoiceList>
        {rows.map((row, ri) => (
          <PriceRow
            key={row.option_value ?? "_"}
            def={def}
            row={row}
            title={single ? def.label : (row.option_value ?? "")}
            error={errors[rowKey(def.attribute_key, row.option_value)]}
            onChange={(change) => onChange(ri, change)}
          />
        ))}
      </ChoiceList>
      {groupError && <FieldError id={`${id}-error`} message={groupError} />}
      {!single && (
        // PRD Frontend 5.9: tautan per isian, jadi sub-kategori dan isiannya sudah terisi di formulir usulan (usulan D368).
        <p className="text-sm text-muted-foreground">
          Nilai yang kamu layani belum ada?{" "}
          <Link
            href={proposalHref({ request_type: "NEW_ATTRIBUTE_OPTION", subcategory_id: subcategoryId, attribute_key: def.attribute_key })}
            className="font-medium text-brand-strong underline underline-offset-3 hover:text-brand-subtle-foreground"
          >
            Usulkan pilihan<span className="sr-only"> untuk {def.label}</span>
          </Link>
        </p>
      )}
    </fieldset>
  )
}

function PriceRow({
  def,
  row,
  title,
  error,
  onChange,
}: {
  def: Attribute
  row: PriceRowDraft
  title: string
  error?: string
  onChange: (change: Partial<PriceRowDraft>) => void
}) {
  const id = useId()
  const perUnit = def.data_type === "NUMBER"
  const unit = def.unit ?? "unit"
  const amountLabel = perUnit ? `Harga per ${unit}` : `Tambahan harga ${title}`
  return (
    <div
      className={cn(
        "flex flex-col gap-2 px-4 py-3 transition-colors duration-150 sm:flex-row sm:items-center sm:gap-4",
        row.offered && SELECTED_ROW,
        row.inactive && "bg-muted",
      )}
    >
      <label className={cn("flex min-h-11 min-w-0 flex-1 touch-manipulation items-center gap-3", row.inactive ? "cursor-not-allowed" : "cursor-pointer")}>
        <input
          type="checkbox"
          checked={row.offered}
          disabled={row.inactive}
          onChange={(event) => onChange({ offered: event.target.checked })}
          className="size-5 shrink-0 cursor-pointer accent-primary outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed"
        />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className={cn("text-base font-medium break-words", row.inactive && "text-muted-foreground")}>{title}</span>
          {row.duration_minutes && <span className="text-sm text-muted-foreground">Lama pengerjaan {formatDurasi(row.duration_minutes)}</span>}
          {perUnit && <span className="text-sm text-muted-foreground">Pelanggan memilih jumlah {unit}, harganya dikali jumlah itu.</span>}
          {def.data_type === "BOOLEAN" && <span className="text-sm text-muted-foreground">Pelanggan bisa menambahkannya saat memesan.</span>}
          {row.inactive && (
            <Badge tone="neutral" className="mt-1">
              Dinonaktifkan admin
            </Badge>
          )}
        </span>
      </label>
      <div className="flex flex-col gap-1 pl-8 sm:w-44 sm:pl-0">
        <label htmlFor={`${id}-amount`} className="sr-only">
          {amountLabel}
        </label>
        <div className="flex items-center gap-2">
          <Input
            id={`${id}-amount`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Rp0…"
            disabled={!row.offered}
            className="tabular-nums"
            value={row.delta === "" ? "" : formatRupiah(amountOf(digitsOnly(row.delta)))}
            onChange={(event) => onChange({ delta: digitsOnly(event.target.value) })}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
          />
          {perUnit && <span className="shrink-0 text-sm text-muted-foreground">/ {unit}</span>}
        </div>
        {error && <FieldError id={`${id}-error`} message={error} />}
      </div>
    </div>
  )
}

/**
 * Pratinjau untuk pelanggan dari harga yang BELUM disimpan, memakai rumus formulir pesan (D216): OptionPicker
 * dan PriceBreakdown berlabel Perkiraan. Tidak ada nominal yang dikirim ke server (aturan web 2).
 */
function PricePreview({ listing, defs, groups }: { listing: OwnerListing; defs: Attribute[]; groups: PriceGroupDraft[] }) {
  const headingId = useId()
  const { options, blocked } = useMemo(() => orderableOptions(defs, previewPrices(groups)), [defs, groups])
  const [selection, setSelection] = useState<Selection>(() => initialSelection(options))
  const price = estimateOrderPrice(listing.price, options, selection)
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 rounded-lg border border-border bg-muted p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h3 id={headingId} className="text-h3 font-semibold">
          Pratinjau untuk pelanggan
        </h3>
        <p className="text-sm text-muted-foreground">
          Coba pilih seperti pelanggan. Harga dasar dari info jasa yang tersimpan, Pilihan dari isian di atas walau belum disimpan.
        </p>
      </div>
      {blocked ? (
        <p className="text-sm font-medium">Pelanggan belum bisa memesan: ada Pilihan wajib yang belum punya harga.</p>
      ) : (
        <>
          {options.length > 0 && (
            <OptionPicker options={options} value={selection} onChange={(key, value) => setSelection((s) => ({ ...s, [key]: value }))} errors={{}} />
          )}
          <PriceBreakdown price={price} estimate className="rounded-lg border border-border bg-card p-4" />
        </>
      )}
    </section>
  )
}
