import { specErrors, toSpecDraft } from "@/features/catalog/attribute-values"
import type { Attribute } from "@/types/api/catalog"
import type { OwnerListing } from "@/types/api/listing"
import type { ProviderType } from "@/types/api/provider"
import { optionDefs } from "./option-price-rows"

// Syarat tayang D92 dihitung di client (usulan D361) supaya pemilik melihat yang kurang SEBELUM menekan
// Tayangkan. Penentunya tetap server: 409 LISTING_HAS_NO_WORKER dan 422 ATTRIBUTE_VALIDATION_FAILED dari
// PATCH status dipetakan kembali ke daftar ini.

/** Id bagian editor, juga id elemen tujuan tautan dari daftar syarat. */
export type EditorSection = "info" | "pilihan" | "foto" | "faq" | "pekerja"

export const SECTION_ANCHOR: Record<EditorSection, string> = {
  info: "bagian-info",
  pilihan: "bagian-pilihan",
  foto: "bagian-foto",
  faq: "bagian-faq",
  pekerja: "bagian-pekerja",
}

export const SECTION_LABEL: Record<EditorSection, string> = {
  info: "Info jasa",
  pilihan: "Pilihan dan harga",
  foto: "Foto",
  faq: "FAQ",
  pekerja: "Pekerja",
}

export type PublishRuleId = "subcategory" | "spec" | "options" | "worker" | "unsaved"

export interface PublishRule {
  id: PublishRuleId
  met: boolean
  label: string
  /** Bagian yang harus dibuka untuk memenuhinya. */
  section: EditorSection | null
}

export function publishRules({
  listing,
  defs,
  providerType,
  dirty,
}: {
  listing: OwnerListing
  /** null kalau sub-kategori atau kategorinya sudah dinonaktifkan admin (GET attributes 404). */
  defs: Attribute[] | null
  providerType: ProviderType
  /** Bagian yang punya perubahan belum disimpan. */
  dirty: EditorSection[]
}): PublishRule[] {
  const rules: PublishRule[] = []
  rules.push({
    id: "subcategory",
    met: defs !== null,
    label: defs !== null ? "Jenis jasa aktif" : "Jenis jasa ini sedang dinonaktifkan admin",
    section: null,
  })
  if (defs !== null) {
    // Server memeriksa nilai TERSIMPAN terhadap definisi terkini: key lama dan nilai nonaktif ikut gagal.
    const draft = toSpecDraft(defs, listing.attributes)
    const specOk =
      draft.droppedKeys.length === 0 && Object.keys(draft.stale).length === 0 && Object.keys(specErrors(defs, draft.values)).length === 0
    rules.push({ id: "spec", met: specOk, label: "Spesifikasi lengkap", section: "info" })

    const offered = new Set(
      listing.option_prices.filter((p) => p.is_offered).map((p) => `${p.attribute_key}:${p.option_value ?? ""}`),
    )
    const optionsOk = optionDefs(defs)
      .filter((d) => d.is_required)
      .every((d) =>
        d.data_type === "SELECT" || d.data_type === "MULTISELECT"
          ? (d.options ?? []).some((o) => o.is_active && offered.has(`${d.attribute_key}:${o.value}`))
          : offered.has(`${d.attribute_key}:`),
      )
    rules.push({ id: "options", met: optionsOk, label: "Setiap Pilihan wajib punya harga", section: "pilihan" })
  }
  rules.push({
    id: "worker",
    met: listing.workers.length > 0,
    label: providerType === "BUSINESS" ? "Minimal satu pekerja dipetakan" : "Kamu terpetakan sebagai pekerja",
    section: providerType === "BUSINESS" ? "pekerja" : null,
  })
  rules.push({
    id: "unsaved",
    met: dirty.length === 0,
    label: dirty.length === 0 ? "Semua perubahan tersimpan" : `Simpan dulu: ${dirty.map((s) => SECTION_LABEL[s]).join(", ")}`,
    section: dirty[0] ?? null,
  })
  return rules
}

export const canPublish = (listing: OwnerListing, rules: PublishRule[]) =>
  (listing.status === "DRAFT" || listing.status === "INACTIVE") && rules.every((r) => r.met)
