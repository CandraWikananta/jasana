"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { z } from "zod"
import { AttributeFields } from "@/components/shared/attribute-fields"
import { Button } from "@/components/ui/button"
import { specErrors, toSpecDraft, type SpecValues } from "@/features/catalog/attribute-values"
import { attr, DARURAT, MATERIAL } from "@/features/listings/editor/fixtures"
import type { Attribute } from "@/types/api/catalog"

// Peraga AttributeFields (usulan D359): keenam tipe isian Spesifikasi, termasuk TEXT dan DATE yang belum dipakai
// sub-kategori mana pun di data simulasi, serta nilai lama yang sudah dinonaktifkan admin.
const DEFS: Attribute[] = [
  MATERIAL,
  DARURAT,
  attr({
    attribute_key: "merek",
    label: "Merek dilayani",
    data_type: "MULTISELECT",
    attribute_role: "SPEC",
    is_required: true,
    display_order: 3,
    options: [
      { value: "Sharp", is_active: true, duration_minutes: null },
      { value: "Daikin", is_active: true, duration_minutes: null },
    ],
  }),
  attr({ attribute_key: "garansi_hari", label: "Garansi", unit: "hari", data_type: "NUMBER", attribute_role: "SPEC", display_order: 4, validation_rule: { min: 0, max: 90 } }),
  attr({ attribute_key: "catatan", label: "Catatan alat", data_type: "TEXT", attribute_role: "SPEC", display_order: 5, validation_rule: { max: 300 } }),
  attr({ attribute_key: "berlaku_mulai", label: "Berlaku mulai", data_type: "DATE", attribute_role: "SPEC", display_order: 6 }),
]
// Material "Kabel lama" dan merek "LG" sudah dinonaktifkan admin; "ukuran_lama" isian yang sudah tidak aktif.
const DRAFT = toSpecDraft(DEFS, { material: "Kabel lama", layanan_darurat: true, merek: ["Sharp", "LG"], garansi_hari: 30, ukuran_lama: "XL" })

const schema = z.object({ attributes: z.record(z.union([z.string(), z.array(z.string()), z.boolean()])) }).superRefine((values, ctx) => {
  for (const [key, message] of Object.entries(specErrors(DEFS, values.attributes))) ctx.addIssue({ code: "custom", path: ["attributes", key], message })
})

export function AttributeFieldsDemo() {
  const { control, handleSubmit } = useForm<{ attributes: SpecValues }>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: { attributes: DRAFT.values },
  })
  return (
    <form onSubmit={handleSubmit(() => undefined)} noValidate className="flex max-w-2xl flex-col gap-6">
      <AttributeFields control={control} defs={DEFS} stale={DRAFT.stale} />
      <Button type="submit" variant="outline" className="self-start">
        Periksa isian
      </Button>
    </form>
  )
}
