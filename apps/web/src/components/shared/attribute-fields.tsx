"use client"

import { TriangleAlert } from "lucide-react"
import { useId } from "react"
import { Controller, type Control, type FieldValues, type Path } from "react-hook-form"
import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { describedBy, FieldError } from "@/features/auth/components/field-error"
import { specDefs, type SpecInput } from "@/features/catalog/attribute-values"
import type { Attribute } from "@/types/api/catalog"

/** TEXT dengan batas di atas ini memakai Textarea (usulan D359). */
const TEXTAREA_FROM = 150

/**
 * Perender generik isian Spesifikasi untuk editor jasa (PRD Frontend 6, Design System 6.2, usulan D359). Label,
 * satuan, wajib, dan batas dari definisi; tidak ada formulir khusus per sub-kategori (D2). Nilai disimpan di
 * `attributes.<key>` formulir pemanggil.
 */
export function AttributeFields<T extends FieldValues>({
  control,
  defs,
  stale = {},
  after,
}: {
  control: Control<T>
  defs: Attribute[]
  /** Nilai lama yang sudah dinonaktifkan admin per key (toSpecDraft). */
  stale?: Record<string, string[]>
  /** Tambahan di bawah satu isian, misalnya tautan "Usulkan pilihan" di editor jasa (usulan D399). */
  after?: (def: Attribute) => React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-6">
      {specDefs(defs).map((def) => {
        const input = (
          <Controller
            key={def.attribute_key}
            control={control}
            name={`attributes.${def.attribute_key}` as Path<T>}
            render={({ field, fieldState }) => (
              <SpecField
                def={def}
                value={field.value as SpecInput | undefined}
                onChange={field.onChange}
                onBlur={field.onBlur}
                inputRef={field.ref}
                error={fieldState.error?.message}
                stale={stale[def.attribute_key]}
              />
            )}
          />
        )
        const extra = after?.(def)
        if (!extra) return input
        return (
          <div key={def.attribute_key} className="flex flex-col gap-2">
            {input}
            {extra}
          </div>
        )
      })}
    </div>
  )
}

function RequiredMark({ required }: { required: boolean }) {
  return <span className="text-sm font-normal text-muted-foreground">{required ? "Wajib" : "Opsional"}</span>
}

function StaleNote({ id, values }: { id: string; values?: string[] }) {
  if (!values || values.length === 0) return null
  const quoted = values.map((v) => `“${v}”`).join(", ")
  return (
    <p id={id} className="flex items-start gap-1.5 text-sm text-muted-foreground">
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
      {values.length === 1
        ? `Pilihan lama ${quoted} sudah dinonaktifkan admin. Pilih yang lain.`
        : `Pilihan lama ${quoted} sudah dinonaktifkan admin dan dilepas.`}
    </p>
  )
}

function SpecField({
  def,
  value,
  onChange,
  onBlur,
  inputRef,
  error,
  stale,
}: {
  def: Attribute
  value: SpecInput | undefined
  onChange: (value: SpecInput) => void
  onBlur: () => void
  inputRef: React.Ref<HTMLInputElement | HTMLTextAreaElement | HTMLButtonElement>
  error?: string
  stale?: string[]
}) {
  const id = useId()
  const errorId = error ? `${id}-error` : undefined
  const staleId = stale && stale.length > 0 ? `${id}-stale` : undefined
  const label = def.unit ? `${def.label} (${def.unit})` : def.label

  if (def.data_type === "SELECT" || def.data_type === "MULTISELECT") {
    const multi = def.data_type === "MULTISELECT"
    const options = (def.options ?? []).filter((o) => o.is_active)
    const selected = multi ? (Array.isArray(value) ? value : []) : typeof value === "string" ? value : ""
    return (
      <fieldset aria-describedby={describedBy(staleId, errorId)} className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 flex items-baseline gap-2 text-base font-semibold">
          {label} <RequiredMark required={def.is_required} />
        </legend>
        <ChoiceList>
          {!multi && !def.is_required && (
            <ChoiceRow type="radio" name={`spek-${def.attribute_key}`} value="" checked={selected === ""} onChange={() => onChange("")} title="Tidak ditentukan" />
          )}
          {options.map((option, index) => {
            const checked = Array.isArray(selected) ? selected.includes(option.value) : selected === option.value
            return (
              <ChoiceRow
                key={option.value}
                type={multi ? "checkbox" : "radio"}
                name={`spek-${def.attribute_key}`}
                value={option.value}
                checked={checked}
                describedBy={errorId}
                title={option.value}
                inputRef={index === 0 ? (inputRef as React.Ref<HTMLInputElement>) : undefined}
                onChange={(on) => {
                  if (!multi) onChange(option.value)
                  else {
                    const current = Array.isArray(selected) ? selected : []
                    onChange(on ? [...current, option.value] : current.filter((v) => v !== option.value))
                  }
                  onBlur()
                }}
              />
            )
          })}
        </ChoiceList>
        {staleId && <StaleNote id={staleId} values={stale} />}
        {errorId && <FieldError id={errorId} message={error} />}
      </fieldset>
    )
  }

  if (def.data_type === "BOOLEAN") {
    return (
      <div className="flex flex-col gap-2">
        <ChoiceList>
          <div className="flex min-h-14 items-center gap-3 px-4 py-3">
            <label htmlFor={`${id}-switch`} className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5">
              <span className="flex items-baseline gap-2 text-base font-semibold">
                {label} <RequiredMark required={def.is_required} />
              </span>
              <span className="text-sm text-muted-foreground">{value === true ? "Ya" : "Tidak"}</span>
            </label>
            <Switch
              id={`${id}-switch`}
              ref={inputRef as React.Ref<HTMLButtonElement>}
              checked={value === true}
              onCheckedChange={(checked) => {
                onChange(checked)
                onBlur()
              }}
              aria-describedby={errorId}
            />
          </div>
        </ChoiceList>
        {errorId && <FieldError id={errorId} message={error} />}
      </div>
    )
  }

  const text = typeof value === "string" ? value : ""
  const control = {
    id: `${id}-input`,
    value: text,
    onBlur,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": errorId,
  }
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${id}-input`} className="flex items-baseline gap-2 text-sm font-medium">
        {label} <RequiredMark required={def.is_required} />
      </label>
      {def.data_type === "TEXT" && (def.validation_rule?.max ?? 0) > TEXTAREA_FROM ? (
        <Textarea {...control} ref={inputRef as React.Ref<HTMLTextAreaElement>} rows={3} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input
          {...control}
          ref={inputRef as React.Ref<HTMLInputElement>}
          type={def.data_type === "DATE" ? "date" : "text"}
          inputMode={def.data_type === "NUMBER" ? "decimal" : undefined}
          autoComplete="off"
          className={def.data_type === "TEXT" ? undefined : "max-w-56 tabular-nums"}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {errorId && <FieldError id={errorId} message={error} />}
    </div>
  )
}
