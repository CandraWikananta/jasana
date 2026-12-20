import { describe, expect, it } from "vitest"
import type { KycDocument } from "@/types/api/admin"
import type { ProviderDetail } from "@/types/api/provider"
import { documentSlots, lacksServiceArea, registrationView, requiredReady, uploadedFor, uploadOrder, upgradeState } from "./registration"

const doc = (over: Partial<KycDocument>): KycDocument => ({
  id: "d1",
  document_type: "KTP",
  status: "PENDING",
  note: null,
  uploaded_at: "2026-12-01T01:00:00.000Z",
  reviewed_at: null,
  ...over,
})

const provider = (over: Partial<ProviderDetail> = {}): ProviderDetail => ({
  id: "p1",
  user_id: "u1",
  provider_type: "INDIVIDUAL",
  requested_provider_type: null,
  business_name: null,
  bio: null,
  verification_status: "DRAFT",
  verified_at: null,
  rejection_reason: null,
  base_address: null,
  base_latitude: -8.65,
  base_longitude: 115.21,
  service_radius_km: 10,
  rating_average: 0,
  rating_count: 0,
  completed_orders_count: 0,
  created_at: "2026-12-01T00:00:00.000Z",
  updated_at: "2026-12-01T00:00:00.000Z",
  documents: [],
  missing_documents: [],
  ...over,
})

describe("registrationView", () => {
  it("belum pernah mendaftar: formulir data usaha", () => {
    expect(registrationView(null)).toBe("form")
  })
  it.each([
    ["DRAFT", "documents"],
    ["PENDING", "pending"],
    ["REJECTED", "rejected"],
    ["VERIFIED", "verified"],
    ["SUSPENDED", "suspended"],
  ] as const)("%s -> %s", (status, view) => {
    expect(registrationView(provider({ verification_status: status }))).toBe(view)
  })
})

describe("documentSlots (D46)", () => {
  it("perorangan: KTP, swafoto, sertifikat opsional", () => {
    const slots = documentSlots("INDIVIDUAL")
    expect(slots.map((s) => s.id)).toEqual(["KTP", "SELFIE_KTP", "CERTIFICATE"])
    expect(slots.find((s) => s.id === "CERTIFICATE")?.requirement).toBeNull()
  })
  it("usaha: ditambah satu isian NPWP atau izin usaha", () => {
    const business = documentSlots("BUSINESS").find((s) => s.id === "business")
    expect(business?.types).toEqual(["NPWP", "BUSINESS_LICENSE"])
    expect(business?.requirement).toBe("NPWP_OR_BUSINESS_LICENSE")
  })
})

describe("uploadedFor", () => {
  const [ktp, , certificate] = documentSlots("INDIVIDUAL")
  const business = documentSlots("BUSINESS").find((s) => s.id === "business")!

  it("hanya dokumen PENDING putaran ini yang dihitung, bukan yang ditolak", () => {
    expect(uploadedFor(ktp!, [doc({ status: "REJECTED" })])).toBeUndefined()
    expect(uploadedFor(ktp!, [doc({ id: "baru" }), doc({ id: "lama", status: "REJECTED" })])?.id).toBe("baru")
  })
  it("isian usaha terpenuhi oleh izin usaha juga", () => {
    expect(uploadedFor(business, [doc({ document_type: "BUSINESS_LICENSE" })])?.document_type).toBe("BUSINESS_LICENSE")
  })
  it("sertifikat tidak menutup KTP", () => {
    expect(uploadedFor(ktp!, [doc({ document_type: "CERTIFICATE" })])).toBeUndefined()
    expect(uploadedFor(certificate!, [doc({ document_type: "CERTIFICATE" })])).toBeDefined()
  })
})

describe("lacksServiceArea (D98)", () => {
  it("tanpa lokasi atau radius, jasa tidak akan muncul di pencarian", () => {
    expect(lacksServiceArea(provider())).toBe(false)
    expect(lacksServiceArea(provider({ base_latitude: null }))).toBe(true)
    expect(lacksServiceArea(provider({ service_radius_km: null }))).toBe(true)
  })
})

describe("upgradeState (D47, usulan D353)", () => {
  const verified = { verification_status: "VERIFIED", verified_at: "2026-12-02T00:00:00.000Z" } as const

  it("usaha dengan pekerja tidak punya pengajuan", () => {
    expect(upgradeState(provider({ ...verified, provider_type: "BUSINESS" }))).toEqual({ kind: "business" })
  })
  it("pengajuan tercatat tanpa dokumen: lengkapi dokumen", () => {
    const p = provider({ ...verified, requested_provider_type: "BUSINESS", missing_documents: ["NPWP_OR_BUSINESS_LICENSE"] })
    expect(upgradeState(p)).toEqual({ kind: "needs-document" })
  })
  it("pengajuan dengan dokumen: menunggu admin", () => {
    const p = provider({ ...verified, requested_provider_type: "BUSINESS", missing_documents: [] })
    expect(upgradeState(p)).toEqual({ kind: "in-review" })
  })
  it("alasan tolak diambil dari dokumen usaha yang ditolak SETELAH terverifikasi, yang terbaru", () => {
    const p = provider({
      ...verified,
      documents: [
        doc({ id: "awal", document_type: "NPWP", status: "REJECTED", note: "pendaftaran awal", reviewed_at: "2026-12-01T05:00:00.000Z" }),
        doc({ id: "a", document_type: "NPWP", status: "REJECTED", note: "buram", reviewed_at: "2026-12-03T00:00:00.000Z" }),
        doc({ id: "b", document_type: "BUSINESS_LICENSE", status: "REJECTED", note: "kedaluwarsa", reviewed_at: "2026-12-04T00:00:00.000Z" }),
        doc({ id: "c", document_type: "KTP", status: "REJECTED", note: "bukan usaha", reviewed_at: "2026-12-05T00:00:00.000Z" }),
      ],
    })
    expect(upgradeState(p)).toEqual({ kind: "idle", rejection: { note: "kedaluwarsa", at: "2026-12-04T00:00:00.000Z" } })
  })
  it("penolakan pendaftaran awal tidak dianggap penolakan naik tipe", () => {
    const p = provider({
      ...verified,
      documents: [doc({ document_type: "NPWP", status: "REJECTED", note: "awal", reviewed_at: "2026-12-01T05:00:00.000Z" })],
    })
    expect(upgradeState(p)).toEqual({ kind: "idle", rejection: null })
  })
})

describe("uploadOrder (R5)", () => {
  it("sertifikat lebih dulu, dokumen wajib paling akhir dalam urutan isian", () => {
    expect(uploadOrder(documentSlots("BUSINESS")).map((s) => s.id)).toEqual(["CERTIFICATE", "KTP", "SELFIE_KTP", "business"])
    expect(uploadOrder(documentSlots("INDIVIDUAL")).map((s) => s.id)).toEqual(["CERTIFICATE", "KTP", "SELFIE_KTP"])
  })
})

describe("requiredReady (R5)", () => {
  it("menghitung dokumen wajib di server dan berkas terpilih, tanpa sertifikat", () => {
    const slots = documentSlots("BUSINESS")
    const documents = [doc({ document_type: "KTP", status: "PENDING" }), doc({ document_type: "SELFIE_KTP", status: "REJECTED" })]
    expect(requiredReady(slots, documents, () => false)).toEqual({ ready: 1, total: 3 })
    expect(requiredReady(slots, documents, (id) => id === "business" || id === "CERTIFICATE")).toEqual({ ready: 2, total: 3 })
  })
})
