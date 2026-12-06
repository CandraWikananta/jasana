import type { Attribute } from "@/types/api/catalog"
import type { OwnerListing } from "@/types/api/listing"

// Fixture bersama unit test editor jasa dan galeri /dev/ui (bentuk Tukang Listrik di data simulasi).

export function attr(partial: Partial<Attribute> & Pick<Attribute, "attribute_key" | "data_type" | "attribute_role">): Attribute {
  return {
    id: `id-${partial.attribute_key}`,
    subcategory_id: "sub-1",
    label: partial.attribute_key,
    pricing_mode: partial.attribute_role === "SPEC" ? "NONE" : partial.data_type === "NUMBER" ? "PER_UNIT" : "FLAT_PER_OPTION",
    options: null,
    validation_rule: null,
    unit: null,
    is_required: false,
    is_active: true,
    is_filterable: false,
    display_order: 0,
    ...partial,
  }
}

const opts = (...values: string[]) => values.map((value) => ({ value, is_active: true, duration_minutes: null }))

export const MATERIAL = attr({ attribute_key: "material", label: "Material", data_type: "SELECT", attribute_role: "SPEC", is_required: true, options: opts("Disediakan", "Dari pelanggan"), display_order: 1 })
export const DARURAT = attr({ attribute_key: "layanan_darurat", label: "Layanan darurat", data_type: "BOOLEAN", attribute_role: "SPEC", is_required: true, display_order: 2 })
export const PEKERJAAN = attr({ attribute_key: "jenis_pekerjaan", label: "Jenis pekerjaan", data_type: "SELECT", attribute_role: "OPTION", is_required: true, options: opts("Pasang stopkontak", "Ganti MCB"), display_order: 3 })
export const TITIK = attr({ attribute_key: "jumlah_titik", label: "Jumlah titik", data_type: "NUMBER", attribute_role: "OPTION", unit: "titik", validation_rule: { min: 1, max: 20 }, display_order: 4 })

export const DEFS: Attribute[] = [MATERIAL, DARURAT, PEKERJAAN, TITIK]

export function ownerListing(partial: Partial<OwnerListing> = {}): OwnerListing {
  return {
    id: "listing-1",
    subcategory: { id: "sub-1", name: "Tukang Listrik" },
    provider: { id: "prov-1", display_name: "Uji", business_name: "Uji", provider_type: "BUSINESS", rating_average: 0, rating_count: 0 },
    title: "Uji W4b Tukang Listrik",
    description: null,
    price: 100000,
    price_unit: "PER_JOB",
    estimated_duration_minutes: 60,
    attributes: { material: "Disediakan", layanan_darurat: false },
    supports_scheduled: true,
    supports_available_now: false,
    rating_average: 0,
    rating_count: 0,
    order_count: 0,
    photos: [],
    faqs: [],
    option_prices: [],
    created_at: "2026-12-06T00:00:00.000Z",
    updated_at: "2026-12-06T00:00:00.000Z",
    status: "DRAFT",
    attributes_need_update: false,
    workers: [],
    ...partial,
  }
}
