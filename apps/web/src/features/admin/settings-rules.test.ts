import { describe, expect, it } from "vitest"
import { ApiError } from "@/lib/api-client"
import { SETTING_KEYS, type SettingDto, type SettingKey } from "@/types/api/admin"
import { SETTING_GROUPS, SETTING_META } from "./setting-meta"
import { changedKeys, draftChanges, fieldError, formatSettingValue, serverSettingErrors, toPatch, validateDraft, validateOne } from "./settings-rules"

const dto = (key: SettingKey, value: number, min: number, max: number): SettingDto => ({
  key,
  value,
  default_value: value,
  min,
  max,
  description: "",
  source: "DATABASE",
  updated_by: null,
  updated_at: null,
})

const SETTINGS = [
  dto("order_message_rate_per_minute", 20, 1, 120),
  dto("listing_faq_max_items", 10, 1, 30),
  dto("withdrawal_min_amount", 50000, 10000, 10000000),
  dto("withdrawal_admin_fee", 6500, 0, 50000),
]

describe("setting-meta", () => {
  it("setiap kunci registri backend punya label, satuan, keterangan, dan kelompok yang ada", () => {
    expect(Object.keys(SETTING_META).sort()).toEqual([...SETTING_KEYS].sort())
    const groups = new Set(SETTING_GROUPS.map((g) => g.id))
    for (const key of SETTING_KEYS) expect(groups.has(SETTING_META[key].group)).toBe(true)
  })

  it("teks UI tidak memakai istilah yang dilarang glosarium", () => {
    const forbidden = /\b(order|listing|withdraw\w*|dispute|available now|scheduled|chat|chatbot|worker|provider|client|escrow|settlement|kyc|online)\b/i
    for (const key of SETTING_KEYS) {
      expect(SETTING_META[key].label).not.toMatch(forbidden)
      expect(SETTING_META[key].hint).not.toMatch(forbidden)
    }
    for (const g of SETTING_GROUPS) expect(g.title).not.toMatch(forbidden)
  })
})

describe("format dan pemeriksaan isian", () => {
  it("format per satuan", () => {
    expect(formatSettingValue("withdrawal_min_amount", 50000)).toBe("Rp50.000")
    expect(formatSettingValue("platform_fee_percentage", 10)).toBe("10%")
    expect(formatSettingValue("geolocation_radius_meters", 1000)).toBe("1.000 meter")
  })

  it("kosong, pecahan, dan di luar rentang ditolak; batas rentang sah", () => {
    const s = SETTINGS[0]!
    expect(fieldError(s, "")).toBe("Isi nilainya")
    expect(fieldError(s, "2,5")).toBe("Isi bilangan bulat tanpa titik atau koma")
    expect(fieldError(s, "-1")).toBe("Isi bilangan bulat tanpa titik atau koma")
    expect(fieldError(s, "0")).toBe("Paling kecil 1 pesan")
    expect(fieldError(s, "121")).toBe("Paling besar 120 pesan")
    expect(fieldError(s, "1")).toBeNull()
    expect(fieldError(s, "120")).toBeNull()
  })

  it("hanya isian yang berbeda dari server yang dianggap berubah", () => {
    expect(changedKeys(SETTINGS, { order_message_rate_per_minute: "20", listing_faq_max_items: " 10 " })).toEqual([])
    expect(changedKeys(SETTINGS, { order_message_rate_per_minute: "21" })).toEqual(["order_message_rate_per_minute"])
  })

  it("perubahan lama ke baru dan body PATCH", () => {
    const changes = draftChanges(SETTINGS, { order_message_rate_per_minute: "21" })
    expect(changes).toEqual([{ key: "order_message_rate_per_minute", from: 20, to: 21 }])
    expect(toPatch(changes)).toEqual({ order_message_rate_per_minute: 21 })
  })
})

describe("relasi biaya admin dan minimum pencairan (D84, D199)", () => {
  it("biaya admin sama dengan minimum ditahan di isian biaya, dengan saran urutan (H262)", () => {
    expect(validateDraft(SETTINGS, { withdrawal_admin_fee: "50000" })).toEqual({
      withdrawal_admin_fee: "Biaya admin harus di bawah minimum pencairan (Rp50.000). Naikkan minimum pencairan dulu, lalu biaya admin.",
    })
  })

  it("minimum diturunkan di bawah biaya admin ditahan di isian minimum", () => {
    expect(validateDraft(SETTINGS, { withdrawal_min_amount: "10000", withdrawal_admin_fee: "6500" })).toEqual({})
    expect(validateDraft(dtoPair(12000), { withdrawal_min_amount: "11000" })).toEqual({
      withdrawal_min_amount: "Minimum pencairan harus di atas biaya admin (Rp12.000). Turunkan biaya admin dulu, lalu minimum pencairan.",
    })
  })

  it("keduanya dinaikkan bersamaan dinilai dari nilai sesudah perubahan", () => {
    expect(validateDraft(SETTINGS, { withdrawal_min_amount: "100000", withdrawal_admin_fee: "60000" })).toEqual({
      withdrawal_admin_fee: "Paling besar Rp50.000",
    })
    expect(validateDraft(SETTINGS, { withdrawal_min_amount: "100000", withdrawal_admin_fee: "50000" })).toEqual({})
  })
})

describe("dialog ubah satu parameter (D420)", () => {
  it("nilai sama ditolak, rentang diperiksa, nilai sah lolos", () => {
    expect(validateOne(SETTINGS, "order_message_rate_per_minute", " 20 ")).toBe("Nilainya masih sama dengan nilai sekarang. Ubah dulu atau tekan Batal.")
    expect(validateOne(SETTINGS, "order_message_rate_per_minute", "121")).toBe("Paling besar 120 pesan")
    expect(validateOne(SETTINGS, "order_message_rate_per_minute", "21")).toBeNull()
  })

  it("relasi dinilai terhadap nilai tersimpan yang lain dan menyarankan urutan", () => {
    expect(validateOne(SETTINGS, "withdrawal_admin_fee", "50000")).toBe(
      "Biaya admin harus di bawah minimum pencairan (Rp50.000). Naikkan minimum pencairan dulu, lalu biaya admin.",
    )
    expect(validateOne(dtoPair(12000), "withdrawal_min_amount", "12000")).toBe(
      "Minimum pencairan harus di atas biaya admin (Rp12.000). Turunkan biaya admin dulu, lalu minimum pencairan.",
    )
    expect(validateOne(SETTINGS, "withdrawal_min_amount", "60000")).toBeNull()
  })
})

function dtoPair(fee: number): SettingDto[] {
  return [dto("withdrawal_min_amount", 50000, 10000, 10000000), dto("withdrawal_admin_fee", fee, 0, 50000)]
}

describe("galat PATCH dari server", () => {
  it("409 FAQ ditaruh di barisnya dengan angka dari details", () => {
    const err = new ApiError(409, "SETTING_CONFLICTS_WITH_DATA", [{ path: "listing_faq_max_items", message: "Minimal 4" }])
    expect(serverSettingErrors(err, { listing_faq_max_items: "3" }, SETTINGS)).toEqual({
      rows: { listing_faq_max_items: "Tidak bisa di bawah 4, jumlah FAQ aktif terbanyak di satu jasa saat ini" },
      summary: null,
    })
  })

  it("422 relasi biaya admin memakai kalimat yang sama dengan browser; pesan teknis server tidak tampil", () => {
    const err = new ApiError(422, "VALIDATION_ERROR", [
      { path: "withdrawal_admin_fee", message: "withdrawal_admin_fee (60000) harus lebih kecil dari withdrawal_min_amount (50000)" },
    ])
    const { rows } = serverSettingErrors(err, { withdrawal_admin_fee: "50000" }, SETTINGS)
    expect(rows.withdrawal_admin_fee).toBe("Biaya admin harus di bawah minimum pencairan (Rp50.000). Naikkan minimum pencairan dulu, lalu biaya admin.")
  })

  it("422 relasi yang tidak terlihat di browser (nilai lain baru berubah) tetap menyarankan urutan", () => {
    const err = new ApiError(422, "VALIDATION_ERROR", [{ path: "withdrawal_min_amount", message: "teknis" }])
    const { rows } = serverSettingErrors(err, { withdrawal_min_amount: "40000" }, SETTINGS)
    expect(rows.withdrawal_min_amount).toBe("Minimum pencairan harus di atas biaya admin. Turunkan biaya admin dulu, lalu minimum pencairan.")
  })

  it("galat tanpa baris jatuh ke ringkasan", () => {
    const { rows, summary } = serverSettingErrors(new ApiError(500, "INTERNAL_ERROR"), {}, SETTINGS)
    expect(rows).toEqual({})
    expect(summary).toBe("Terjadi kesalahan di server. Coba lagi beberapa saat.")
  })
})
