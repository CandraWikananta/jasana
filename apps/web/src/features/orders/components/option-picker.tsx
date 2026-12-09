"use client"

import { Minus, Plus } from "lucide-react"
import { useId } from "react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { FieldError } from "@/features/auth/components/field-error"
import { formatDelta, formatDurasi } from "@/lib/format"
import { cn } from "@/lib/utils"
import { repeatsDuration, type OfferedOption, type OptionValue, type Selection } from "../order-form"
import { ChoiceList, ChoiceRow } from "@/components/shared/choice-list"

/** Penanda elemen pertama yang difokus saat kirim gagal (DS 10), juga untuk kontrol yang bukan input. */
export const ERROR_FOCUS_ATTR = "data-error-focus"

/**
 * Perender generik atribut OPTION (PRD Frontend 6, usulan D276). Label, satuan, wajib, dan batas
 * dari definisi; tidak ada formulir khusus per sub-kategori (D2).
 */
export function OptionPicker({
  options,
  value,
  onChange,
  errors,
}: {
  options: OfferedOption[]
  value: Selection
  onChange: (key: string, value: OptionValue) => void
  errors: Partial<Record<string, string>>
}) {
  return (
    <div className="flex flex-col gap-6">
      {options.map((option) => (
        <OptionField
          key={option.def.attribute_key}
          option={option}
          value={value[option.def.attribute_key]}
          onChange={(next) => onChange(option.def.attribute_key, next)}
          error={errors[option.def.attribute_key]}
        />
      ))}
    </div>
  )
}

function OptionField({
  option: { def, rows },
  value,
  onChange,
  error,
}: {
  option: OfferedOption
  value: OptionValue
  onChange: (value: OptionValue) => void
  error?: string
}) {
  const id = useId()
  const errorId = error ? `${id}-error` : undefined
  const focusMark: Record<string, string> = error ? { [ERROR_FOCUS_ATTR]: "" } : {}
  const name = `opsi-${def.attribute_key}`
  const required = (
    <span className="text-sm font-normal text-muted-foreground">{def.is_required ? "Wajib" : "Opsional"}</span>
  )

  if (def.data_type === "BOOLEAN") {
    const row = rows[0]
    return (
      <div className="flex flex-col gap-2">
        <ChoiceList>
          <div className="flex min-h-14 items-center gap-3 px-4 py-3">
            <label htmlFor={`${id}-switch`} className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5">
              <span className="flex items-baseline gap-2 text-base font-semibold">
                {def.label} {required}
              </span>
              <span className="text-sm text-muted-foreground tabular-nums">{formatDelta(row.price_delta)}</span>
            </label>
            <Switch
              id={`${id}-switch`}
              checked={value === true}
              onCheckedChange={(checked) => onChange(checked)}
              aria-describedby={errorId}
              {...focusMark}
            />
          </div>
        </ChoiceList>
        {errorId && <FieldError id={errorId} message={error} />}
      </div>
    )
  }

  return (
    <fieldset aria-describedby={errorId} className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 flex items-baseline gap-2 text-base font-semibold">
        {def.label} {required}
      </legend>
      {def.data_type === "NUMBER" ? (
        <UnitStepper def={def} row={rows[0]} value={typeof value === "number" ? value : undefined} onChange={onChange} focusMark={focusMark} />
      ) : (
        <ChoiceList>
          {def.data_type === "SELECT" && !def.is_required && (
            <ChoiceRow type="radio" name={name} value="" checked={value === undefined} onChange={() => onChange(undefined)} title="Tidak perlu" />
          )}
          {rows.map((row, i) => {
            const optionValue = row.option_value ?? ""
            const checked = Array.isArray(value) ? value.includes(optionValue) : value === optionValue
            const minutes = def.options?.find((o) => o.value === optionValue)?.duration_minutes
            return (
              <ChoiceRow
                key={optionValue}
                type={def.data_type === "MULTISELECT" ? "checkbox" : "radio"}
                name={name}
                value={optionValue}
                checked={checked}
                describedBy={errorId}
                title={optionValue}
                description={minutes && !repeatsDuration(optionValue, minutes) ? `Lama pengerjaan ${formatDurasi(minutes)}` : undefined}
                trailing={formatDelta(row.price_delta)}
                onChange={(on) => {
                  if (def.data_type !== "MULTISELECT") return onChange(optionValue)
                  const current = Array.isArray(value) ? value : []
                  onChange(on ? [...current, optionValue] : current.filter((v) => v !== optionValue))
                }}
                {...(i === 0 ? { focusMark } : {})}
              />
            )
          })}
        </ChoiceList>
      )}
      {errorId && <FieldError id={errorId} message={error} />}
    </fieldset>
  )
}

/** Jumlah PER_UNIT: bilangan bulat saja (D89), batas dari validation_rule. Opsional: di bawah batas bawah = tidak dipilih. */
function UnitStepper({
  def,
  row,
  value,
  onChange,
  focusMark,
}: {
  def: OfferedOption["def"]
  row: OfferedOption["rows"][number]
  value: number | undefined
  onChange: (value: number | undefined) => void
  focusMark: Record<string, string>
}) {
  const unit = def.unit ?? "unit"
  const floor = Math.max(def.validation_rule?.min ?? 1, def.is_required ? 0 : 1)
  const max = def.validation_rule?.max
  const canDecrease = value !== undefined && (def.is_required ? value > floor : true)
  const canIncrease = max === undefined || (value ?? 0) < max
  return (
    <ChoiceList>
      <div className={cn("flex min-h-14 flex-wrap items-center justify-between gap-3 px-4 py-2", value !== undefined && "bg-brand-subtle ring-2 ring-brand ring-inset")}>
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={!canDecrease}
            aria-label={`Kurangi ${def.label}`}
            onClick={() => onChange(value === undefined || value - 1 < floor ? undefined : value - 1)}
            {...focusMark}
          >
            <Minus aria-hidden />
          </Button>
          <output aria-live="polite" className="min-w-16 text-center text-base font-semibold tabular-nums">
            {value ?? 0} {unit}
          </output>
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={!canIncrease}
            aria-label={`Tambah ${def.label}`}
            onClick={() => onChange(value === undefined ? floor : value + 1)}
            {...focusMark}
          >
            <Plus aria-hidden />
          </Button>
        </div>
        <span className="text-sm font-semibold tabular-nums">
          {row.price_delta === 0 ? formatDelta(0) : `${formatDelta(row.price_delta)} / ${unit}`}
        </span>
      </div>
    </ChoiceList>
  )
}

