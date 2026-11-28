"use client"

import { useState } from "react"
import { PriceBreakdown } from "@/components/shared/price-breakdown"
import { OptionPicker } from "@/features/orders/components/option-picker"
import { estimateOrderPrice, initialSelection, orderableOptions, type Selection } from "@/features/orders/order-form"
import type { Attribute } from "@/types/api/catalog"
import type { OptionPrice } from "@/types/api/listing"

// Peraga OptionPicker dan PriceBreakdown (usulan D276): satu atribut tiap tipe, angka seperti servis AC.
const base = { subcategory_id: "s", attribute_role: "OPTION", validation_rule: null, unit: null, options: null, is_active: true, is_filterable: false } as const
const DEFS: Attribute[] = [
  { ...base, id: "1", attribute_key: "jenis", label: "Jenis pekerjaan", data_type: "SELECT", pricing_mode: "FLAT_PER_OPTION", is_required: true, display_order: 1,
    options: [{ value: "Cuci AC", is_active: true, duration_minutes: 60 }, { value: "Perbaikan", is_active: true, duration_minutes: 120 }] },
  { ...base, id: "2", attribute_key: "unit", label: "Jumlah unit AC", data_type: "NUMBER", pricing_mode: "PER_UNIT", unit: "unit", is_required: true, display_order: 2, validation_rule: { min: 1, max: 20 } },
  { ...base, id: "3", attribute_key: "tambahan", label: "Layanan tambahan", data_type: "MULTISELECT", pricing_mode: "FLAT_PER_OPTION", is_required: false, display_order: 3,
    options: [{ value: "Cuci Outdoor Unit", is_active: true, duration_minutes: null }, { value: "Vakum Sistem", is_active: true, duration_minutes: null }] },
  { ...base, id: "4", attribute_key: "freon", label: "Tambah freon", data_type: "BOOLEAN", pricing_mode: "FLAT_PER_OPTION", is_required: false, display_order: 4 },
]
const row = (attribute_key: string, option_value: string | null, price_delta: number): OptionPrice => ({
  attribute_key, label: "", data_type: "SELECT", pricing_mode: "FLAT_PER_OPTION", unit: null, option_value, price_delta, duration_minutes: null,
})
const PRICES = [row("jenis", "Cuci AC", 0), row("jenis", "Perbaikan", 85_000), row("unit", null, 60_000), row("tambahan", "Cuci Outdoor Unit", 30_000), row("tambahan", "Vakum Sistem", 70_000), row("freon", null, 150_000)]
const { options } = orderableOptions(DEFS, PRICES)

export function OrderFormDemo() {
  const [value, setValue] = useState<Selection>(() => ({ ...initialSelection(options), jenis: "Perbaikan" }))
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <OptionPicker options={options} value={value} errors={{}} onChange={(key, next) => setValue((v) => ({ ...v, [key]: next }))} />
      <div className="flex flex-col gap-6">
        <PriceBreakdown price={estimateOrderPrice(80_000, options, value)} estimate className="rounded-lg border border-border bg-card p-4" />
      </div>
    </div>
  )
}
