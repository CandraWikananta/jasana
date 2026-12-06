import { describe, expect, it } from "vitest"
import { ApiError } from "@/lib/api-error"
import { DEFS, ownerListing } from "./fixtures"
import { infoFormSchema, mapInfoFormError, OPTIONS_INCOMPLETE, toCreateBody, toInfoFormValues, toUpdatePatch } from "./listing-schemas"

const listing = ownerListing({ attributes: { material: "Kabel lama", layanan_darurat: true } })

describe("infoFormSchema", () => {
  const valid = { ...toInfoFormValues(ownerListing(), DEFS) }

  it("menerima nilai jasa yang lengkap", () => {
    expect(infoFormSchema(DEFS).safeParse(valid).success).toBe(true)
  })

  it("mode, durasi, harga, dan Spesifikasi wajib", () => {
    const result = infoFormSchema(DEFS).safeParse({
      ...valid,
      price: "0",
      estimated_duration_minutes: "10",
      supports_scheduled: false,
      attributes: { material: "", layanan_darurat: false },
    })
    expect(result.success).toBe(false)
    const paths = result.error!.issues.map((i) => i.path.join("."))
    expect(paths.sort()).toEqual(["attributes.material", "estimated_duration_minutes", "price", "supports_scheduled"])
  })
})

describe("toUpdatePatch", () => {
  it("hanya field yang berubah; attributes tidak ikut kalau Spesifikasi tidak diubah, walau nilai tersimpannya nonaktif", () => {
    const values = { ...toInfoFormValues(listing, DEFS), title: "Uji W4b Tukang Listrik Baru", price: "125.000" }
    expect(toUpdatePatch(values, listing, DEFS, false)).toEqual({ title: "Uji W4b Tukang Listrik Baru", price: 125000 })
  })

  it("Spesifikasi diubah: objek lengkap tanpa nilai nonaktif", () => {
    const values = { ...toInfoFormValues(listing, DEFS), attributes: { material: "Disediakan", layanan_darurat: true } }
    expect(toUpdatePatch(values, listing, DEFS, true)).toEqual({ attributes: { material: "Disediakan", layanan_darurat: true } })
  })

  it("deskripsi kosong menjadi null, durasi lama yang null wajib diisi", () => {
    const old = ownerListing({ description: "Lama", estimated_duration_minutes: null })
    const values = { ...toInfoFormValues(old, DEFS), description: "  ", estimated_duration_minutes: "90" }
    expect(toUpdatePatch(values, old, DEFS, false)).toEqual({ description: null, estimated_duration_minutes: 90 })
  })
})

describe("toCreateBody", () => {
  it("tanpa nominal hasil hitungan, hanya field listing", () => {
    const body = toCreateBody({ ...toInfoFormValues(ownerListing(), DEFS), subcategory_id: "sub-1", category_id: "cat-1" }, DEFS)
    expect(Object.keys(body).sort()).toEqual([
      "attributes",
      "description",
      "estimated_duration_minutes",
      "price",
      "subcategory_id",
      "supports_available_now",
      "supports_scheduled",
      "title",
    ])
  })
})

describe("mapInfoFormError", () => {
  it("isian Spesifikasi dan field biasa", () => {
    const view = mapInfoFormError(new ApiError(422, "ATTRIBUTE_VALIDATION_FAILED", [{ path: "attributes.material", message: "x" }], null, null))
    expect(view.fields).toEqual({ "attributes.material": "Periksa lagi isian ini." })
    const basic = mapInfoFormError(new ApiError(422, "VALIDATION_ERROR", [{ path: "supports_scheduled", message: "x" }], null, null))
    expect(basic).toEqual({ fields: { supports_scheduled: "Pilih minimal satu cara pesan." }, form: null })
  })

  it("harga Pilihan wajib yang belum lengkap pada jasa bertanda perlu dilengkapi", () => {
    const view = mapInfoFormError(new ApiError(422, "ATTRIBUTE_VALIDATION_FAILED", [{ path: "option_prices.jenis_pekerjaan", message: "x" }], null, null))
    expect(view).toEqual({ fields: {}, form: OPTIONS_INCOMPLETE })
  })
})
