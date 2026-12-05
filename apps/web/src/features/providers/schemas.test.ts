import { describe, expect, it } from "vitest"
import { ApiError } from "@/lib/api-error"
import {
  businessFormSchema,
  changesServiceArea,
  mapBusinessFormError,
  parseRadius,
  toApplyInput,
  toBusinessFormValues,
  toProfilePatch,
  type BusinessFormValues,
} from "./schemas"

const point = { lat: -8.65, lng: 115.2167 }
const values = (over: Partial<BusinessFormValues> = {}): BusinessFormValues => ({
  provider_type: "INDIVIDUAL",
  business_name: "",
  bio: "",
  base_address: "",
  point,
  service_radius_km: "10",
  ...over,
})

describe("parseRadius", () => {
  it.each([
    ["10", 10],
    ["7,5", 7.5],
    ["12.25", 12.25],
    [" 999,99 ", 999.99],
  ])("%s -> %s", (input, km) => expect(parseRadius(input)).toBe(km))
  it.each(["", "0", "0,00", "1000", "1,234", "-5", "abc", "5 km"])("%s ditolak", (input) => expect(parseRadius(input)).toBeNull())
})

describe("businessFormSchema", () => {
  it("lokasi basis dan radius wajib walau opsional di backend (usulan D350)", () => {
    const result = businessFormSchema.safeParse(values({ point: null, service_radius_km: "" }))
    expect(result.success).toBe(false)
    const paths = result.success ? [] : result.error.issues.map((i) => i.path[0])
    expect(paths).toEqual(expect.arrayContaining(["point", "service_radius_km"]))
  })
  it("nama usaha wajib untuk BUSINESS, opsional untuk perorangan", () => {
    expect(businessFormSchema.safeParse(values()).success).toBe(true)
    const business = businessFormSchema.safeParse(values({ provider_type: "BUSINESS", business_name: "  " }))
    expect(business.success).toBe(false)
    expect(business.success ? null : business.error.issues[0]?.path).toEqual(["business_name"])
  })
  it("tipe usaha harus dipilih", () => {
    expect(businessFormSchema.safeParse(values({ provider_type: "" as "INDIVIDUAL" })).success).toBe(false)
  })
})

describe("toApplyInput", () => {
  it("isian kosong dikirim null, radius sebagai angka, tanpa nominal atau field lain", () => {
    expect(toApplyInput(values({ business_name: " Sejuk ", service_radius_km: "7,5" }), point)).toEqual({
      provider_type: "INDIVIDUAL",
      business_name: "Sejuk",
      bio: null,
      base_address: null,
      base_latitude: -8.65,
      base_longitude: 115.2167,
      service_radius_km: 7.5,
    })
  })
})

describe("toProfilePatch", () => {
  const current = {
    provider_type: "INDIVIDUAL" as const,
    business_name: "Sejuk",
    bio: null,
    base_address: "Jl. Uji",
    base_latitude: -8.65,
    base_longitude: 115.2167,
    service_radius_km: 10,
  }

  it("tanpa perubahan: objek kosong", () => {
    expect(toProfilePatch(toBusinessFormValues(current), point, current)).toEqual({})
  })
  it("hanya field yang berubah; mengosongkan mengirim null", () => {
    const patch = toProfilePatch(toBusinessFormValues({ ...current, base_address: null, bio: "Baru" }), point, current)
    expect(patch).toEqual({ base_address: null, bio: "Baru" })
    expect(changesServiceArea(patch)).toBe(false)
  })
  it("lokasi selalu dikirim berpasangan, dan radius dianggap mengubah area layanan", () => {
    const moved = toProfilePatch(toBusinessFormValues(current), { lat: -8.7, lng: 115.2167 }, current)
    expect(moved).toEqual({ base_latitude: -8.7, base_longitude: 115.2167 })
    expect(changesServiceArea(moved)).toBe(true)
    const radius = toProfilePatch({ ...toBusinessFormValues(current), service_radius_km: "12,5" }, point, current)
    expect(radius).toEqual({ service_radius_km: 12.5 })
    expect(changesServiceArea(radius)).toBe(true)
  })
  it("radius dari server tampil dengan koma desimal", () => {
    expect(toBusinessFormValues({ ...current, service_radius_km: 7.5 }).service_radius_km).toBe("7,5")
  })
})

describe("mapBusinessFormError", () => {
  it("422 koordinat ke isian peta, radius ke isiannya", () => {
    const error = new ApiError(422, "VALIDATION_ERROR", [
      { path: "base_longitude", message: "base_latitude dan base_longitude harus dikirim berpasangan" },
      { path: "service_radius_km", message: "service_radius_km harus lebih dari nol" },
    ])
    const view = mapBusinessFormError(error)
    expect(Object.keys(view.fields).sort()).toEqual(["point", "service_radius_km"])
    expect(view.form).toBeNull()
  })
  it("409 masih anggota aktif usaha lain: pesan di atas formulir", () => {
    const view = mapBusinessFormError(new ApiError(409, "WORKER_MEMBERSHIP_CONFLICT"))
    expect(view.fields).toEqual({})
    expect(view.form).toMatch(/aktif di usaha lain/)
  })
})
