import type { Attribute, AttributeDataType, AttributeRole, PricingMode } from "@/types/api/catalog"

/**
 * Salinan aturan definisi atribut backend (`attribute-rules.ts` checkAttributeDefinition) untuk kenyamanan
 * admin. Server tetap penentu; galat 422-nya dipetakan sebagai cadangan.
 */

/** Tipe yang sah per peran (D72). Pilihan TEXT dan DATE tidak punya cara menghitung tambahan harga. */
export const TYPES_FOR_ROLE: Record<AttributeRole, readonly AttributeDataType[]> = {
  SPEC: ["TEXT", "NUMBER", "BOOLEAN", "SELECT", "MULTISELECT", "DATE"],
  OPTION: ["SELECT", "MULTISELECT", "BOOLEAN", "NUMBER"],
}

/**
 * Usulan D baru (W7b): cara hitung harga diturunkan dari peran dan tipe, tidak dipilih admin, sehingga
 * kombinasi tidak sah tidak bisa dikirim. Pemetaan D72 satu-satu.
 */
export function pricingModeFor(role: AttributeRole, type: AttributeDataType): PricingMode {
  if (role === "SPEC") return "NONE"
  return type === "NUMBER" ? "PER_UNIT" : "FLAT_PER_OPTION"
}

export const hasValueList = (type: AttributeDataType) => type === "SELECT" || type === "MULTISELECT"
/** D100 aturan (1): hanya Pilihan bertipe pilih satu yang boleh membawa durasi. */
export const canBeTimed = (role: AttributeRole, type: AttributeDataType) => role === "OPTION" && type === "SELECT"
export const isFilterableType = (type: AttributeDataType) => type === "BOOLEAN" || hasValueList(type)

export const ATTRIBUTE_KEY_PATTERN = /^[a-z][a-z0-9_]*$/
/** Slug kategori dan sub-kategori, sama dengan skema backend (catalog.schema.ts). */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/ // token-check-ignore: regex slug, bukan kelas CSS
export const DURATION_MIN = 15
export const DURATION_MAX = 720

export const isTimedAttribute = (a: Pick<Attribute, "options">) => (a.options ?? []).some((o) => o.duration_minutes != null)

/** D100 (2) dan D103 (3): atribut berdurasi lain yang masih aktif di sub-kategori yang sama. */
export function otherActiveTimed(siblings: readonly Attribute[], selfId: string | null): Attribute | null {
  return siblings.find((a) => a.id !== selfId && a.is_active && isTimedAttribute(a)) ?? null
}

export interface OptionDraft {
  value: string
  is_active: boolean
  /** Teks isian menit; kosong berarti tanpa durasi. */
  duration: string
}

/** Galat daftar nilai, atau null kalau sah. Urutan cek mengikuti backend. */
export function optionsError(options: readonly OptionDraft[], timed: boolean): string | null {
  if (options.length === 0) return "Tambahkan minimal satu nilai"
  const values = options.map((o) => o.value.trim())
  if (values.some((v) => v === "")) return "Nilai tidak boleh kosong"
  if (values.some((v) => v.length > 100)) return "Nilai paling panjang 100 karakter"
  if (new Set(values).size !== values.length) return "Ada nilai yang kembar"
  if (!options.some((o) => o.is_active)) return "Minimal satu nilai harus aktif"
  if (timed) {
    // D103: nilai nonaktif boleh tanpa durasi, tetapi yang terisi tetap harus dalam batas.
    for (const o of options) {
      if (o.duration.trim() === "") {
        if (o.is_active) return `Isi durasi untuk “${o.value.trim()}”`
        continue
      }
      const n = Number(o.duration)
      if (!Number.isInteger(n) || n < DURATION_MIN || n > DURATION_MAX)
        return `Durasi “${o.value.trim()}” harus ${DURATION_MIN} sampai ${DURATION_MAX} menit`
    }
  }
  return null
}

/** Slug dari nama: huruf kecil, angka, dan tanda hubung, sesuai skema backend. */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120)
    .replace(/-+$/, "")
}

/** Kunci isian dari label: snake_case diawali huruf, maksimal 50 karakter. */
export function attributeKeyFrom(label: string): string {
  const key = slugify(label).replace(/-/g, "_").slice(0, 50).replace(/_+$/, "")
  return /^[a-z]/.test(key) ? key : key ? `isian_${key}`.slice(0, 50) : ""
}

// ---------------------------------------------------------------------------------------------------------------
// Tabel bertingkat (usulan D418)
// ---------------------------------------------------------------------------------------------------------------

/** Sub-kategori beserta kategorinya di pohon GET /admin/catalog, atau null kalau tidak ada. */
export function findSubcategory<S extends { id: string }, C extends { id: string; subcategories: S[] }>(
  tree: readonly C[],
  subId: string,
): { category: C; subcategory: S } | null {
  for (const category of tree) {
    const subcategory = category.subcategories.find((s) => s.id === subId)
    if (subcategory) return { category, subcategory }
  }
  return null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i // token-check-ignore: regex UUID, bukan kelas CSS

/** `?sub=<id>` dari pengalih /admin/katalog/[id] dan tautan usulan. Nilai yang bukan UUID diabaikan. */
export function catalogSubParam(params: URLSearchParams): string | null {
  const sub = params.get("sub")?.trim() ?? ""
  return UUID.test(sub) ? sub.toLowerCase() : null
}
