import { describe, expect, it } from "vitest"
import { ApiError } from "@/lib/api-error"
import { ORDER_FORM_ERRORS } from "@/lib/error-messages"
import type { Attribute } from "@/types/api/catalog"
import type { OptionPrice } from "@/types/api/listing"
import {
  estimateDuration,
  estimateOrderPrice,
  initialSelection,
  mapCreateOrderError,
  orderableOptions,
  orderFormSchema,
  OTHER_LOCATION,
  repeatsDuration,
  toCreateOrderBody,
  type OrderFormValues,
} from "./order-form"

function attr(overrides: Partial<Attribute>): Attribute {
  return {
    id: overrides.attribute_key ?? "a",
    subcategory_id: "s",
    attribute_key: "a",
    label: "A",
    data_type: "SELECT",
    attribute_role: "OPTION",
    pricing_mode: "FLAT_PER_OPTION",
    options: null,
    validation_rule: null,
    unit: null,
    is_required: false,
    is_active: true,
    is_filterable: false,
    display_order: 0,
    ...overrides,
  }
}

const price = (attribute_key: string, option_value: string | null, price_delta: number): OptionPrice => ({
  attribute_key,
  label: attribute_key,
  data_type: "SELECT",
  pricing_mode: "FLAT_PER_OPTION",
  unit: null,
  option_value,
  price_delta,
  duration_minutes: null,
})

// Bentuk servis AC: tipe (SELECT berdurasi), jumlah unit (PER_UNIT), freon (BOOLEAN), dan atribut SPEC.
const DEFS: Attribute[] = [
  attr({ attribute_key: "jumlah_unit", label: "Jumlah unit", data_type: "NUMBER", pricing_mode: "PER_UNIT", unit: "unit", is_required: true, validation_rule: { min: 1, max: 10 }, display_order: 2 }),
  attr({
    attribute_key: "tipe_ac",
    label: "Tipe AC",
    is_required: true,
    display_order: 1,
    options: [
      { value: "1/2 - 1 PK", is_active: true, duration_minutes: 60 },
      { value: "1,5 - 2 PK", is_active: true, duration_minutes: 90 },
      { value: "Cassette", is_active: true, duration_minutes: 120 },
    ],
  }),
  attr({ attribute_key: "freon", label: "Tambah freon", data_type: "BOOLEAN", display_order: 3 }),
  attr({ attribute_key: "merek", label: "Merek", data_type: "TEXT", attribute_role: "SPEC" }),
  attr({ attribute_key: "lama", label: "Lama", is_active: false }),
]
const PRICES: OptionPrice[] = [
  price("tipe_ac", "1/2 - 1 PK", 0),
  price("tipe_ac", "1,5 - 2 PK", 25_000),
  price("jumlah_unit", null, 75_000),
  price("freon", null, 150_000),
  price("lama", "x", 1),
]

describe("orderableOptions", () => {
  it("hanya OPTION aktif urut display_order, hanya nilai yang ditawarkan", () => {
    const { options, blocked } = orderableOptions(DEFS, PRICES)
    expect(blocked).toBe(false)
    expect(options.map((o) => o.def.attribute_key)).toEqual(["tipe_ac", "jumlah_unit", "freon"])
    // Cassette tidak punya baris harga, jadi tidak bisa dipilih.
    expect(options[0].rows.map((r) => r.option_value)).toEqual(["1/2 - 1 PK", "1,5 - 2 PK"])
  })

  it("atribut wajib tanpa nilai ditawarkan memblokir; yang opsional disembunyikan", () => {
    expect(orderableOptions(DEFS, PRICES.filter((p) => p.attribute_key !== "tipe_ac")).blocked).toBe(true)
    const { options, blocked } = orderableOptions(DEFS, PRICES.filter((p) => p.attribute_key !== "freon"))
    expect(blocked).toBe(false)
    expect(options.map((o) => o.def.attribute_key)).not.toContain("freon")
  })
})

describe("estimateOrderPrice dan estimateDuration", () => {
  const { options } = orderableOptions(DEFS, PRICES)

  it("servis AC: delta SELECT + PER_UNIT dikali jumlah + BOOLEAN", () => {
    const selection = { tipe_ac: "1,5 - 2 PK", jumlah_unit: 3, freon: true }
    expect(estimateOrderPrice(100_000, options, selection)).toEqual({
      listing_base_amount: 100_000,
      options: [
        { attribute_key: "tipe_ac", label: "Tipe AC", option_value: "1,5 - 2 PK", quantity: 1, unit_delta: 25_000, amount: 25_000 },
        { attribute_key: "jumlah_unit", label: "Jumlah unit", option_value: null, quantity: 3, unit_delta: 75_000, amount: 225_000 },
        { attribute_key: "freon", label: "Tambah freon", option_value: null, quantity: 1, unit_delta: 150_000, amount: 150_000 },
      ],
      options_amount: 400_000,
      total_amount: 500_000,
    })
  })

  it("delta nol tetap satu baris, switch mati tidak dihitung", () => {
    const est = estimateOrderPrice(100_000, options, { ...initialSelection(options), tipe_ac: "1/2 - 1 PK" })
    expect(est.options.map((l) => [l.attribute_key, l.amount])).toEqual([["tipe_ac", 0], ["jumlah_unit", 75_000]])
    expect(est.total_amount).toBe(175_000)
  })

  it("durasi dari opsi berdurasi, selain itu dari listing", () => {
    expect(estimateDuration(45, options, { tipe_ac: "1,5 - 2 PK" })).toBe(90)
    expect(estimateDuration(45, options, {})).toBe(45)
  })

  it("nilai awal: jumlah wajib dari batas bawah, switch mati", () => {
    expect(initialSelection(options)).toEqual({ jumlah_unit: 1, freon: false })
  })
})

const NOW = Date.parse("2026-11-29T02:00:00.000Z") // 10.00 WITA

function values(overrides: Partial<OrderFormValues> = {}): OrderFormValues {
  return {
    booking_mode: "SCHEDULED",
    date: "2026-11-30",
    time: "09:00",
    address_id: "11111111-1111-4111-8111-111111111111",
    service_address: "",
    point: null,
    gps: null,
    service_notes: "",
    selected_options: { tipe_ac: "1/2 - 1 PK", jumlah_unit: 2, freon: false },
    ...overrides,
  }
}

describe("toCreateOrderBody", () => {
  const LISTING = "22222222-2222-4222-8222-222222222222"
  const MONEY_KEYS = ["total_amount", "platform_fee", "provider_earning", "listing_base_amount", "options_amount", "amount"]

  it("alamat tersimpan, jadwal WITA ke UTC, tanpa nominal sama sekali", () => {
    const body = toCreateOrderBody(LISTING, values({ service_notes: "  pagar hijau  " }))
    expect(body).toEqual({
      listing_id: LISTING,
      booking_mode: "SCHEDULED",
      scheduled_at: "2026-11-30T01:00:00.000Z",
      service_notes: "pagar hijau",
      selected_options: { tipe_ac: "1/2 - 1 PK", jumlah_unit: 2, freon: false },
      location_source: "SAVED_ADDRESS",
      address_id: "11111111-1111-4111-8111-111111111111",
    })
    for (const key of MONEY_KEYS) expect(JSON.stringify(body)).not.toContain(`"${key}"`)
  })

  it("Sekarang tanpa scheduled_at; pilihan kosong dibuang", () => {
    const body = toCreateOrderBody(LISTING, values({ booking_mode: "AVAILABLE_NOW", selected_options: { a: undefined, b: [], c: "x" } }))
    expect(body).not.toHaveProperty("scheduled_at")
    expect(body.selected_options).toEqual({ c: "x" })
  })

  it("titik GPS yang tidak digeser: CURRENT_LOCATION dengan akurasi dibulatkan", () => {
    const point = { lat: -8.67, lng: 115.23 }
    const body = toCreateOrderBody(LISTING, values({ address_id: OTHER_LOCATION, service_address: " Jl. Raya 1 ", point, gps: { point, accuracy: 12.6 } }))
    expect(body).toMatchObject({ location_source: "CURRENT_LOCATION", service_address: "Jl. Raya 1", service_latitude: -8.67, service_longitude: 115.23, location_accuracy_m: 13 })
    expect(body).not.toHaveProperty("address_id")
  })

  it("titik digeser dari GPS atau tanpa GPS: MAP_PIN tanpa akurasi", () => {
    const gps = { point: { lat: -8.67, lng: 115.23 }, accuracy: 10 }
    const moved = toCreateOrderBody(LISTING, values({ address_id: OTHER_LOCATION, service_address: "x", point: { lat: -8.6701, lng: 115.23 }, gps }))
    expect(moved.location_source).toBe("MAP_PIN")
    expect(moved).not.toHaveProperty("location_accuracy_m")
    const pin = toCreateOrderBody(LISTING, values({ address_id: OTHER_LOCATION, service_address: "x", point: gps.point }))
    expect(pin.location_source).toBe("MAP_PIN")
  })
})

describe("orderFormSchema", () => {
  const { options } = orderableOptions(DEFS, PRICES)
  const schema = orderFormSchema(options, () => NOW)
  const issues = (v: OrderFormValues) => {
    const r = schema.safeParse(v)
    return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path.join("."), i.message]))
  }

  it("isian lengkap lolos", () => expect(issues(values())).toEqual({}))

  it("jadwal kosong atau sudah lewat (dibandingkan sebagai WITA)", () => {
    expect(issues(values({ time: "" }))).toHaveProperty("time")
    expect(issues(values({ date: "2026-11-29", time: "09:45" })).time).toBe(ORDER_FORM_ERRORS.schedulePast)
    expect(issues(values({ date: "2026-11-29", time: "10:15" }))).toEqual({})
    expect(issues(values({ booking_mode: "AVAILABLE_NOW", time: "" }))).toEqual({})
  })

  it("lokasi lain butuh titik dan alamat teks", () => {
    expect(Object.keys(issues(values({ address_id: OTHER_LOCATION })))).toEqual(["point", "service_address"])
  })

  it("pilihan wajib, bilangan bulat, dan batas validation_rule", () => {
    expect(issues(values({ selected_options: { jumlah_unit: 2 } }))["selected_options.tipe_ac"]).toBe("Pilih salah satu.")
    const base = { tipe_ac: "1/2 - 1 PK" }
    expect(issues(values({ selected_options: { ...base, jumlah_unit: 1.5 } }))["selected_options.jumlah_unit"]).toBe("Isi dengan bilangan bulat.")
    expect(issues(values({ selected_options: { ...base, jumlah_unit: 11 } }))["selected_options.jumlah_unit"]).toBe("Maksimal 10.")
    expect(issues(values({ selected_options: base }))["selected_options.jumlah_unit"]).toBe("Isi jumlahnya.")
  })
})

describe("mapCreateOrderError", () => {
  const err = (status: number, code: string | null, details: { path: string; message: string; value?: number | string }[] = [], retry: number | null = null) =>
    new ApiError(status, code, details, retry)

  it("422 scheduled_at ke isian waktu dengan pesan frontend", () => {
    const view = mapCreateOrderError(err(422, "VALIDATION_ERROR", [{ path: "scheduled_at", message: "scheduled_at minimal 10 menit" }]), "SCHEDULED")
    expect(view).toEqual({ fields: { time: ORDER_FORM_ERRORS.scheduleTooSoon }, form: null })
  })

  it("422 atribut dan 409 opsi ke atribut terkait", () => {
    expect(mapCreateOrderError(err(422, "ATTRIBUTE_VALIDATION_FAILED", [{ path: "selected_options.jumlah_unit", message: "x" }]), "SCHEDULED").fields)
      .toEqual({ "selected_options.jumlah_unit": ORDER_FORM_ERRORS.optionInvalid })
    const offered = mapCreateOrderError(err(409, "OPTION_NOT_OFFERED", [{ path: "selected_options.tipe_ac", message: "x" }]), "SCHEDULED")
    expect(offered.fields["selected_options.tipe_ac"]).toBe("Pilihan ini tidak dilayani penyedia. Pilih yang lain.")
  })

  it("422 tanpa path yang dikenal tampil di atas formulir", () => {
    expect(mapCreateOrderError(err(422, "VALIDATION_ERROR", [{ path: "listing_id", message: "x" }]), "SCHEDULED").form).toMatch(/Periksa lagi/)
  })

  it("409 LISTING_NOT_AVAILABLE tanpa sebab: cadangan per mode (usulan D278)", () => {
    expect(mapCreateOrderError(err(409, "LISTING_NOT_AVAILABLE"), "SCHEDULED").form).toBe(ORDER_FORM_ERRORS.notAvailableScheduled)
    expect(mapCreateOrderError(err(409, "LISTING_NOT_AVAILABLE"), "AVAILABLE_NOW").form).toBe(ORDER_FORM_ERRORS.notAvailableNow)
    const unknown = err(409, "LISTING_NOT_AVAILABLE", [{ path: "reason", message: "x", value: "SEBAB_BARU" }])
    expect(mapCreateOrderError(unknown, "SCHEDULED").form).toBe(ORDER_FORM_ERRORS.notAvailableScheduled)
  })

  it("409 LISTING_NOT_AVAILABLE dengan sebab dari details (usulan D385, H164)", () => {
    const because = (value: string, mode: "SCHEDULED" | "AVAILABLE_NOW") =>
      mapCreateOrderError(err(409, "LISTING_NOT_AVAILABLE", [{ path: "reason", message: "x", value }]), mode).form
    expect(because("OUT_OF_RADIUS", "SCHEDULED")).toBe(ORDER_FORM_ERRORS.outOfRadius)
    expect(because("NO_WORKER_AVAILABLE", "AVAILABLE_NOW")).toBe(ORDER_FORM_ERRORS.notAvailableNow)
    expect(because("TAXONOMY_INACTIVE", "SCHEDULED")).toBe(ORDER_FORM_ERRORS.taxonomyInactive)
    expect(because("MODE_NOT_SUPPORTED", "SCHEDULED")).toBe(ORDER_FORM_ERRORS.scheduledNotSupported)
    expect(because("MODE_NOT_SUPPORTED", "AVAILABLE_NOW")).toBe(ORDER_FORM_ERRORS.nowNotSupported)
    expect(because("NO_DURATION", "SCHEDULED")).toBe(ORDER_FORM_ERRORS.listingInactive)
  })

  it("403 jasa sendiri, 404, 429 dengan Retry-After, 500, jaringan", () => {
    expect(mapCreateOrderError(err(403, "FORBIDDEN_ACTOR"), "SCHEDULED").form).toBe(ORDER_FORM_ERRORS.ownListing)
    expect(mapCreateOrderError(err(404, "NOT_FOUND"), "SCHEDULED").form).toBe(ORDER_FORM_ERRORS.targetGone)
    expect(mapCreateOrderError(err(429, "RATE_LIMIT_EXCEEDED", [], 120), "SCHEDULED").form).toBe("Terlalu banyak permintaan. Coba lagi dalam 2 menit.")
    expect(mapCreateOrderError(err(500, "INTERNAL_ERROR"), "SCHEDULED").form).toBe("Terjadi kesalahan di server. Coba lagi beberapa saat.")
    expect(mapCreateOrderError(err(0, null), "SCHEDULED").form).toBe("Terjadi kesalahan. Coba lagi.")
  })
})

describe("repeatsDuration (H166)", () => {
  it("judul yang sama dengan durasinya dianggap berulang, tanpa beda huruf dan spasi", () => {
    expect(repeatsDuration("2 Jam", 120)).toBe(true)
    expect(repeatsDuration(" 1  jam 30 Menit ", 90)).toBe(true)
  })
  it("judul lain tetap diberi keterangan durasi", () => {
    expect(repeatsDuration("Paket 2 jam premium", 120)).toBe(false)
    expect(repeatsDuration("Paket Premium", 120)).toBe(false)
    expect(repeatsDuration("3 Jam", 120)).toBe(false)
  })
})
