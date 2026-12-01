"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Plus, X } from "lucide-react"
import { useCallback, useEffect, useId, useMemo } from "react"
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { FieldError } from "@/features/auth/components/field-error"
import { ATTRIBUTE_ROLE_LABEL, ATTRIBUTE_TYPE_LABEL, PRICING_MODE_LABEL } from "@/lib/enum-labels"
import type { Attribute, AttributeDataType, AttributeRole } from "@/types/api/catalog"
import {
  ATTRIBUTE_KEY_PATTERN,
  attributeKeyFrom,
  canBeTimed,
  hasValueList,
  isFilterableType,
  isTimedAttribute,
  optionsError,
  otherActiveTimed,
  pricingModeFor,
  TYPES_FOR_ROLE,
} from "../catalog-rules"
import { Field, FormFailure, useServerError } from "./catalog-forms"

/** Isian awal untuk membuat dari usulan (W7b): label, peran, tipe, dan nilai dari usulan penyedia. */
export interface AttributeDraft {
  label: string
  attribute_role?: AttributeRole | null
  data_type?: AttributeDataType | null
  values?: string[]
}

const roleField = z.enum(["SPEC", "OPTION"])
const typeField = z.enum(["TEXT", "NUMBER", "BOOLEAN", "SELECT", "MULTISELECT", "DATE"])
const numberText = z.string().trim().refine((v) => v === "" || Number.isFinite(Number(v)), "Isi angka")

const baseSchema = z.object({
  attribute_key: z.string().trim(),
  label: z.string().trim().min(1, "Isi label").max(100, "Label paling panjang 100 karakter"),
  attribute_role: roleField,
  data_type: typeField,
  unit: z.string().trim().max(20, "Satuan paling panjang 20 karakter"),
  is_required: z.boolean(),
  is_filterable: z.boolean(),
  min: numberText,
  max: numberText,
  display_order: z.string().trim().refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= 10_000), "Urutan 0 sampai 10.000"),
  timed: z.boolean(),
  options: z.array(z.object({ value: z.string(), duration: z.string(), is_active: z.boolean(), saved: z.boolean() })),
})
type Values = z.infer<typeof baseSchema>

const FIELDS = {
  attribute_key: { path: "attribute_key", label: "Kunci" },
  label: { path: "label", label: "Label" },
  unit: { path: "unit", label: "Satuan" },
  is_required: { path: "is_required", label: "Wajib diisi" },
  validation_rule: { path: "min", label: "Batas nilai" },
  options: { path: "options", label: "Daftar nilai" },
  display_order: { path: "display_order", label: "Urutan" },
} as const

export function AttributeForm({
  formId,
  attribute,
  draft,
  siblings,
  fromProposal = false,
  serverError,
  onValid,
}: {
  formId: string
  /** Atribut yang diubah; null berarti membuat baru. */
  attribute: Attribute | null
  draft?: AttributeDraft
  /** Atribut lain di sub-kategori yang sama, untuk aturan satu isian berdurasi (D100, D103). */
  siblings: readonly Attribute[]
  /** Usulan yang disetujui selalu opsional dan tanpa durasi (taxonomy.service.ts). */
  fromProposal?: boolean
  serverError: unknown
  onValid: (body: Record<string, unknown>) => void
}) {
  const id = useId()
  const editing = attribute !== null
  const otherTimed = otherActiveTimed(siblings, attribute?.id ?? null)

  const schema = useMemo(
    () =>
      baseSchema.superRefine((v, ctx) => {
        const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message })
        if (!editing && !ATTRIBUTE_KEY_PATTERN.test(v.attribute_key)) issue("attribute_key", "Huruf kecil, angka, dan garis bawah, diawali huruf")
        if (!editing && v.attribute_key.length > 50) issue("attribute_key", "Kunci paling panjang 50 karakter")
        if (!TYPES_FOR_ROLE[v.attribute_role].includes(v.data_type)) issue("data_type", "Tipe ini tidak bisa dipakai sebagai Pilihan")
        if (hasValueList(v.data_type)) {
          const err = optionsError(v.options, v.timed)
          if (err) issue("options", err)
        }
        if (v.timed && otherTimed) issue("timed", `Sudah ada isian berdurasi yang aktif: ${otherTimed.label}`)
        if (v.data_type === "NUMBER" && v.min !== "" && v.max !== "" && Number(v.min) > Number(v.max))
          issue("max", "Batas atas tidak boleh di bawah batas bawah")
      }),
    [editing, otherTimed],
  )

  const rule = attribute?.validation_rule
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      attribute_key: attribute?.attribute_key ?? (draft ? attributeKeyFrom(draft.label) : ""),
      label: attribute?.label ?? draft?.label ?? "",
      attribute_role: attribute?.attribute_role ?? draft?.attribute_role ?? "SPEC",
      data_type: attribute?.data_type ?? draft?.data_type ?? "TEXT",
      unit: attribute?.unit ?? "",
      is_required: attribute?.is_required ?? false,
      is_filterable: attribute?.is_filterable ?? false,
      min: rule?.min == null ? "" : String(rule.min),
      max: rule?.max == null ? "" : String(rule.max),
      display_order: attribute ? String(attribute.display_order) : "",
      timed: attribute ? isTimedAttribute(attribute) : false,
      options:
        attribute?.options?.map((o) => ({ value: o.value, is_active: o.is_active, duration: o.duration_minutes == null ? "" : String(o.duration_minutes), saved: true })) ??
        draft?.values?.map((value) => ({ value, is_active: true, duration: "", saved: false })) ??
        [],
    },
  })
  const { control, register, handleSubmit, setError, setValue, getFieldState, formState } = form
  const { fields, append, remove } = useFieldArray({ control, name: "options" })
  const failure = useServerError(serverError, FIELDS, setError)
  const e = formState.errors

  const [role, type, timed, label] = useWatch({ control, name: ["attribute_role", "data_type", "timed", "label"] })
  const timedAllowed = canBeTimed(role, type) && !fromProposal

  // Kunci mengikuti label selama admin belum mengubahnya, hanya saat membuat.
  const isKeyDirty = useCallback(() => getFieldState("attribute_key").isDirty, [getFieldState])
  useEffect(() => {
    if (!editing && !isKeyDirty()) setValue("attribute_key", attributeKeyFrom(label ?? ""))
  }, [editing, label, isKeyDirty, setValue])
  // Tipe yang tidak sah untuk peran baru diganti ke tipe sah pertama; durasi gugur kalau tidak lagi boleh.
  useEffect(() => {
    if (!TYPES_FOR_ROLE[role].includes(type)) setValue("data_type", TYPES_FOR_ROLE[role][0]!)
  }, [role, type, setValue])
  useEffect(() => {
    if (!timedAllowed && timed) setValue("timed", false)
    // D100 (1): isian berdurasi wajib diisi.
    if (timed) setValue("is_required", true)
  }, [timedAllowed, timed, setValue])

  function toBody(v: Values): Record<string, unknown> {
    const options = hasValueList(v.data_type)
      ? v.options.map((o) => ({
          value: o.value.trim(),
          is_active: o.is_active,
          duration_minutes: v.timed && o.duration.trim() !== "" ? Number(o.duration) : null,
        }))
      : undefined
    const numberRule =
      v.data_type === "NUMBER"
        ? v.min === "" && v.max === ""
          ? null
          : { ...(v.min === "" ? {} : { min: Number(v.min) }), ...(v.max === "" ? {} : { max: Number(v.max) }) }
        : undefined
    const shared = {
      label: v.label,
      unit: v.unit || null,
      is_required: fromProposal ? false : v.is_required,
      ...(isFilterableType(v.data_type) ? { is_filterable: v.is_filterable } : {}),
      // TEXT: batas dan regex lama tidak disentuh, karena tidak diedit di sini.
      ...(numberRule === undefined ? {} : { validation_rule: numberRule }),
      ...(options === undefined ? {} : { options }),
      ...(v.display_order === "" ? {} : { display_order: Number(v.display_order) }),
    }
    if (editing) return shared
    return {
      attribute_key: v.attribute_key,
      data_type: v.data_type,
      attribute_role: v.attribute_role,
      pricing_mode: pricingModeFor(v.attribute_role, v.data_type),
      ...shared,
    }
  }

  return (
    <form id={formId} noValidate className="flex flex-col gap-5" onSubmit={handleSubmit((v) => onValid(toBody(v)))}>
      <FormFailure message={failure} />
      <Field label="Label" hint="Tampil ke penyedia dan pelanggan." error={e.label?.message}>
        {(p) => <Input {...p} {...register("label")} autoComplete="off" placeholder="Jenis kendaraan…" />}
      </Field>

      {editing ? (
        <dl className="grid gap-3 rounded-lg border border-border p-4 text-sm sm:grid-cols-2">
          <ReadOnly label="Kunci">
            <span translate="no" className="font-mono">
              {attribute.attribute_key}
            </span>
          </ReadOnly>
          <ReadOnly label="Peran">{ATTRIBUTE_ROLE_LABEL[attribute.attribute_role]}</ReadOnly>
          <ReadOnly label="Tipe">{ATTRIBUTE_TYPE_LABEL[attribute.data_type]}</ReadOnly>
          <ReadOnly label="Harga">{PRICING_MODE_LABEL[attribute.pricing_mode]}</ReadOnly>
          <p className="text-muted-foreground sm:col-span-2">
            Kunci, peran, tipe, dan cara hitung harga tidak bisa diubah setelah dibuat (D87). Untuk menggantinya, nonaktifkan isian ini lalu buat yang baru.
          </p>
        </dl>
      ) : (
        <>
          <Field label="Kunci" hint="Nama teknis penyimpanan nilai. Tidak bisa diubah setelah dibuat." error={e.attribute_key?.message}>
            {(p) => <Input {...p} {...register("attribute_key")} autoComplete="off" spellCheck={false} translate="no" className="font-mono" />}
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Controller
              control={control}
              name="attribute_role"
              render={({ field }) => (
                <Field label="Peran" hint={role === "SPEC" ? "Diisi penyedia di formulir jasa." : "Dipilih pelanggan saat memesan."}>
                  {(p) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger {...p} ref={field.ref} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(["SPEC", "OPTION"] as const).map((r) => (
                          <SelectItem key={r} value={r}>
                            {ATTRIBUTE_ROLE_LABEL[r]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              )}
            />
            <Controller
              control={control}
              name="data_type"
              render={({ field }) => (
                <Field label="Tipe" error={e.data_type?.message}>
                  {(p) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger {...p} ref={field.ref} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TYPES_FOR_ROLE[role].map((t) => (
                          <SelectItem key={t} value={t}>
                            {ATTRIBUTE_TYPE_LABEL[t]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              )}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            Cara hitung harga: <span className="font-medium text-foreground">{PRICING_MODE_LABEL[pricingModeFor(role, type)]}</span>
            {role === "OPTION" ? ". Nominal tambahan diisi penyedia di jasanya." : ". Spesifikasi tidak memengaruhi harga."}
          </p>
        </>
      )}

      {hasValueList(type) && (
        <fieldset className="flex flex-col gap-3" aria-describedby={e.options?.message ? `${id}-options-error` : undefined}>
          <legend className="mb-1.5 text-sm font-medium">Daftar nilai</legend>
          {timedAllowed && (
            <SwitchRow
              label="Nilai menentukan durasi pesanan"
              hint={
                otherTimed && !timed
                  ? `Tidak tersedia: ${otherTimed.label} sudah berdurasi. Satu sub-kategori hanya boleh punya satu isian berdurasi yang aktif (D100).`
                  : "Setiap nilai aktif wajib punya durasi 15 sampai 720 menit, dan isian ini menjadi wajib (D100, D103)."
              }
              checked={timed}
              disabled={Boolean(otherTimed) && !timed}
              onChange={(v) => setValue("timed", v, { shouldValidate: formState.isSubmitted })}
              error={e.timed?.message}
            />
          )}
          {fields.length > 0 && (
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
              {fields.map((row, i) => {
                // Nilai tersimpan tidak bisa diubah, jadi aman dipakai sebagai nama; baris baru dinamai urutannya.
                const name = row.saved ? row.value : `nilai ${i + 1}`
                return (
                  <li key={row.id} className="flex flex-wrap items-center gap-3 p-3">
                    {row.saved ? (
                      <span className="min-w-0 flex-1 basis-40 text-sm font-medium break-words">{row.value}</span>
                    ) : (
                      <Input
                        {...register(`options.${i}.value`)}
                        aria-label={`Nilai ${i + 1}`}
                        autoComplete="off"
                        placeholder="SUV…"
                        className="min-w-0 flex-1 basis-40"
                      />
                    )}
                    {/* Kontrol kanan dibungkus satu, supaya turun baris bersama-sama. */}
                    <div className="flex items-center gap-3">
                      {timed && (
                        <div className="flex items-center gap-2">
                          <Input
                            {...register(`options.${i}.duration`, { setValueAs: (v: string) => v.replace(/\D/g, "") })}
                            aria-label={`Durasi ${name} dalam menit`}
                            inputMode="numeric"
                            autoComplete="off"
                            className="w-20 tabular-nums"
                          />
                          <span className="text-sm text-muted-foreground">menit</span>
                        </div>
                      )}
                      <Controller
                        control={control}
                        name={`options.${i}.is_active`}
                        render={({ field }) => (
                          <label className="flex min-h-11 items-center gap-2 text-sm">
                            <Switch checked={field.value} onCheckedChange={field.onChange} aria-label={`${name} aktif`} />
                            <span aria-hidden>Aktif</span>
                          </label>
                        )}
                      />
                      {!row.saved && (
                        <Button type="button" variant="ghost" size="icon" aria-label={`Hapus nilai ${i + 1}`} onClick={() => remove(i)}>
                          <X aria-hidden />
                        </Button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          {editing && <p className="text-sm text-muted-foreground">Nilai yang sudah tersimpan tidak bisa dihapus atau diganti namanya, hanya dinonaktifkan (D67).</p>}
          <FieldError id={`${id}-options-error`} message={e.options?.message ?? e.options?.root?.message} />
          <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => append({ value: "", duration: "", is_active: true, saved: false })}>
            <Plus aria-hidden />
            Tambah nilai
          </Button>
        </fieldset>
      )}

      {type === "NUMBER" && (
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-1.5 text-sm font-medium">Batas nilai</legend>
          <Field label="Paling kecil" error={e.min?.message}>
            {(p) => <Input {...p} {...register("min")} inputMode="decimal" autoComplete="off" className="tabular-nums" />}
          </Field>
          <Field label="Paling besar" error={e.max?.message}>
            {(p) => <Input {...p} {...register("max")} inputMode="decimal" autoComplete="off" className="tabular-nums" />}
          </Field>
          {role === "OPTION" && <p className="text-sm text-muted-foreground sm:col-span-2">Pelanggan memilih bilangan bulat, dan tambahan harga dikalikan jumlahnya (D89).</p>}
        </fieldset>
      )}

      <Field label="Satuan" hint="Opsional, misalnya m², unit, atau orang." error={e.unit?.message}>
        {(p) => <Input {...p} {...register("unit")} autoComplete="off" className="sm:w-40" />}
      </Field>

      <Controller
        control={control}
        name="is_required"
        render={({ field }) => (
          <SwitchRow
            label="Wajib diisi"
            hint={
              fromProposal
                ? "Isian dari usulan selalu opsional. Jadikan wajib nanti lewat katalog."
                : timed
                  ? "Isian berdurasi selalu wajib (D100)."
                  : "Jasa yang sudah tayang tanpa nilai ini akan ditandai perlu diperbarui (D67)."
            }
            checked={fromProposal ? false : field.value}
            disabled={fromProposal || timed}
            onChange={field.onChange}
          />
        )}
      />
      {isFilterableType(type) && (
        <Controller
          control={control}
          name="is_filterable"
          render={({ field }) => (
            <SwitchRow label="Bisa difilter" hint="Tampil sebagai filter di pencarian jasa." checked={field.value} onChange={field.onChange} />
          )}
        />
      )}
      <Field label="Urutan tampil" hint="Angka kecil tampil lebih dulu. Kosongkan untuk bawaan." error={e.display_order?.message}>
        {(p) => <Input {...p} {...register("display_order")} inputMode="numeric" autoComplete="off" className="tabular-nums sm:w-40" />}
      </Field>
    </form>
  )
}

function ReadOnly({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  )
}

/** Switch berlabel dengan teks bantu; seluruh baris setinggi minimal 44 px (DS 6.1). */
export function SwitchRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
  error,
}: {
  label: string
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
  error?: string
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <Switch
          id={id}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onChange}
          aria-describedby={[hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined}
        />
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}
