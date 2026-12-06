import { describe, expect, it } from "vitest"
import { ApiError } from "@/lib/api-error"
import {
  EMPTY_PROPOSAL,
  mapProposalError,
  parsePrefill,
  proposalDefaults,
  proposalFormSchema,
  proposalHref,
  toTaxonomyRequestBody,
  type ProposalFormValues,
} from "./schemas"

const params = (query: string) => new URLSearchParams(query)
const issues = (values: ProposalFormValues) => {
  const result = proposalFormSchema.safeParse(values)
  return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [String(i.path[0]), i.message]))
}

describe("prefill usulan", () => {
  it("tautan editor bolak-balik lewat query", () => {
    const href = proposalHref({ request_type: "NEW_ATTRIBUTE_OPTION", subcategory_id: "sub-1", attribute_key: "jenis_sofa" })
    expect(href).toBe("/usaha/usulan?jenis=pilihan&sub=sub-1&isian=jenis_sofa")
    expect(parsePrefill(params(href.split("?")[1]!))).toEqual({
      request_type: "NEW_ATTRIBUTE_OPTION",
      category_id: undefined,
      subcategory_id: "sub-1",
      attribute_key: "jenis_sofa",
    })
  })

  it("jenis tidak dikenal atau kosong tidak membuka Sheet", () => {
    expect(parsePrefill(params(""))).toBeNull()
    expect(parsePrefill(params("jenis=NEW_SUBCATEGORY"))).toBeNull()
  })

  it("parameter milik jenis lain dibuang", () => {
    expect(parsePrefill(params("jenis=jenis-jasa&kategori=k1&sub=s1&isian=a"))).toEqual({
      request_type: "NEW_SUBCATEGORY",
      category_id: "k1",
      subcategory_id: undefined,
      attribute_key: undefined,
    })
    expect(proposalDefaults(parsePrefill(params("jenis=isian&sub=s1")))).toMatchObject({ request_type: "NEW_ATTRIBUTE", subcategory_id: "s1" })
  })
})

describe("validasi per jenis", () => {
  it("jenis wajib dipilih", () => {
    expect(issues(EMPTY_PROPOSAL)).toEqual({ request_type: "Pilih jenis usulan" })
  })

  it("jenis jasa baru: kategori, nama, dan uraian wajib; angka dalam batas dan berurutan", () => {
    const base = { ...EMPTY_PROPOSAL, request_type: "NEW_SUBCATEGORY" as const }
    expect(Object.keys(issues(base)).sort()).toEqual(["category_id", "proposed_name", "work_description"])
    const filled = { ...base, category_id: "k1", proposed_name: "Servis Mesin Jahit", work_description: "Bongkar dan setel." }
    expect(issues(filled)).toEqual({})
    expect(issues({ ...filled, duration_min_minutes: "0" })).toHaveProperty("duration_min_minutes")
    expect(issues({ ...filled, duration_min_minutes: "1,5" })).toHaveProperty("duration_min_minutes")
    expect(issues({ ...filled, market_price_min: "200000", market_price_max: "100000" })).toEqual({
      market_price_max: "Harga tertinggi tidak boleh di bawah yang terendah",
    })
  })

  it("isian baru: alasan wajib (D74)", () => {
    const base = { ...EMPTY_PROPOSAL, request_type: "NEW_ATTRIBUTE" as const, subcategory_id: "s1", proposed_name: "Jenis kain" }
    expect(issues(base)).toEqual({ reason: "Ceritakan kenapa isian ini dibutuhkan" })
  })

  it("nilai pilihan: isian wajib setelah sub-kategori dipilih, nama paling banyak 100", () => {
    const base = { ...EMPTY_PROPOSAL, request_type: "NEW_ATTRIBUTE_OPTION" as const, subcategory_id: "s1", proposed_name: "Sofa L" }
    expect(issues(base)).toEqual({ attribute_key: "Pilih isian yang pilihannya kurang" })
    expect(issues({ ...base, attribute_key: "jenis_sofa", proposed_name: "x".repeat(101) })).toHaveProperty("proposed_name")
  })
})

describe("body usulan", () => {
  it("hanya isian milik jenis terpilih yang terkirim, angka jadi integer", () => {
    const values: ProposalFormValues = {
      ...EMPTY_PROPOSAL,
      request_type: "NEW_SUBCATEGORY",
      category_id: "k1",
      subcategory_id: "basi",
      attribute_key: "basi",
      proposed_name: "  Servis Mesin Jahit ",
      work_description: "Bongkar dan setel.",
      duration_min_minutes: "30",
      market_price_max: "150000",
      booking_mode_suggestion: "BOTH",
      proposed_options: "tertinggal dari jenis lain",
    }
    expect(toTaxonomyRequestBody(values)).toEqual({
      request_type: "NEW_SUBCATEGORY",
      category_id: "k1",
      proposed_name: "Servis Mesin Jahit",
      work_description: "Bongkar dan setel.",
      duration_min_minutes: 30,
      market_price_max: 150000,
      booking_mode_suggestion: "BOTH",
    })
  })

  it("isian baru membawa gambaran opsional; 'Belum tahu' tidak dikirim", () => {
    const body = toTaxonomyRequestBody({
      ...EMPTY_PROPOSAL,
      request_type: "NEW_ATTRIBUTE",
      subcategory_id: "s1",
      proposed_name: "Jenis kain",
      reason: "Cara bersihnya beda.",
      affects_price: "tidak",
      proposed_role: "SPEC",
    })
    expect(body).toEqual({
      request_type: "NEW_ATTRIBUTE",
      subcategory_id: "s1",
      proposed_name: "Jenis kain",
      reason: "Cara bersihnya beda.",
      proposed_role: "SPEC",
      affects_price: false,
    })
  })
})

describe("galat server", () => {
  const error = (code: string, details: { path: string; message: string }[] = []) => new ApiError(code === "VALIDATION_ERROR" ? 422 : 429, code, details)

  it("konteks nonaktif dan nilai kembar diberi kalimat sendiri", () => {
    expect(
      mapProposalError(
        error("VALIDATION_ERROR", [
          { path: "subcategory_id", message: "Sub-kategori tidak ditemukan" },
          { path: "proposed_name", message: "Pilihan ini sudah ada" },
        ]),
      ),
    ).toEqual({
      fields: {
        subcategory_id: "Sub-kategori ini sudah tidak tersedia. Pilih sub-kategori lain.",
        proposed_name: "Nilai ini sudah ada di daftar pilihan.",
      },
      form: null,
    })
  })

  it("batas tiga usulan menunggu tampil di atas formulir", () => {
    expect(mapProposalError(error("TAXONOMY_REQUEST_LIMIT"))).toEqual({
      fields: {},
      form: "Kamu sudah punya 3 usulan yang menunggu. Tunggu salah satunya diputuskan.",
    })
  })
})
