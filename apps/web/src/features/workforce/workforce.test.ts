import { describe, expect, it } from "vitest"
import { ApiError } from "@/lib/api-error"
import { ERROR_MESSAGES, getWorkforceErrorMessage } from "@/lib/error-messages"
import type { Me } from "@/types/api/auth"
import type { ProviderWorker } from "@/types/api/provider"
import { getApplyEligibility, otherAssignableCount, parseWorkersTab, splitWorkers, strandedListingTitles } from "./logic"
import { applyFormSchema, mapApplyError, toApplicationInput } from "./schemas"

const PROVIDER = "8b0ef31a-0000-4000-8000-000000000001"
const OTHER = "8b0ef31a-0000-4000-8000-000000000002"
const L1 = "769e89e0-78f6-4fa2-96cf-24c746d1df96"
const L2 = "769e89e0-78f6-4fa2-96cf-24c746d1df97"

const worker = (id: string, overrides: Partial<ProviderWorker> = {}): ProviderWorker => ({
  id,
  display_name: `Pekerja ${id}`,
  is_owner: false,
  membership_status: "ACTIVE",
  accepts_assignments: true,
  is_available: false,
  listings: [],
  user: { id: `u-${id}`, full_name: `Pekerja ${id}` },
  experience_note: null,
  created_at: "2026-12-01T00:00:00.000Z",
  approved_at: null,
  ...overrides,
})

const me = (overrides: Partial<Me> = {}): Me => ({
  id: "u1",
  full_name: "Uji Pekerja",
  email: "uji@contoh.test",
  pending_email: null,
  phone: "+6281200000000",
  role: "CLIENT",
  avatar_url: null,
  email_verified: true,
  email_verified_at: "2026-12-01T00:00:00.000Z",
  created_at: "2026-12-01T00:00:00.000Z",
  provider: null,
  worker: null,
  ...overrides,
})

describe("splitWorkers", () => {
  it("pelamar urut paling lama menunggu, aktif dengan pemilik di depan, REJECTED dan RESIGNED disembunyikan", () => {
    const list = [
      worker("a"),
      worker("p2", { membership_status: "PENDING", created_at: "2026-12-03T00:00:00.000Z" }),
      worker("own", { is_owner: true }),
      worker("p1", { membership_status: "PENDING", created_at: "2026-12-02T00:00:00.000Z" }),
      worker("r", { membership_status: "REJECTED" }),
      worker("x", { membership_status: "RESIGNED" }),
    ]
    const { applicants, active } = splitWorkers(list)
    expect(applicants.map((w) => w.id)).toEqual(["p1", "p2"])
    expect(active.map((w) => w.id)).toEqual(["own", "a"])
  })

  it("otherAssignableCount tidak menghitung pekerja itu sendiri", () => {
    const active = [worker("own", { is_owner: true }), worker("a", { accepts_assignments: false }), worker("b")]
    expect(otherAssignableCount(active, "own")).toBe(1)
    expect(otherAssignableCount(active, "b")).toBe(1)
    expect(otherAssignableCount([worker("own")], "own")).toBe(0)
  })

  it("tab tak dikenal jatuh ke Pelamar", () => {
    expect(parseWorkersTab(null)).toBe("pelamar")
    expect(parseWorkersTab("aktif")).toBe("aktif")
    expect(parseWorkersTab("riwayat")).toBe("pelamar")
  })
})

describe("strandedListingTitles (LISTING_HAS_NO_WORKER)", () => {
  const error = new ApiError(409, "LISTING_HAS_NO_WORKER", [
    { path: "listing_id", message: `${L1} (Judul dari server)` },
    { path: "listing_id", message: `${L2} (Servis (lengkap))` },
  ])

  it("memakai judul dari daftar sendiri kalau ada, selain itu dari pesan server", () => {
    expect(strandedListingTitles(error, [{ id: L1, title: "Uji W4b Tukang Listrik" }])).toEqual(["Uji W4b Tukang Listrik", "Servis (lengkap)"])
  })

  it("kode lain atau galat bukan ApiError menghasilkan daftar kosong", () => {
    expect(strandedListingTitles(new ApiError(409, "WORKER_HAS_INFLIGHT_ORDER"), [])).toEqual([])
    expect(strandedListingTitles(new Error("x"), [])).toEqual([])
  })
})

describe("getApplyEligibility (D33)", () => {
  it("tamu dan sesi yang belum diketahui", () => {
    expect(getApplyEligibility("guest", undefined, PROVIDER)).toBe("guest")
    expect(getApplyEligibility("unknown", undefined, PROVIDER)).toBe("unknown")
    expect(getApplyEligibility("authenticated", undefined, PROVIDER)).toBe("unknown")
  })

  it("pemilik atau pekerja usaha ini, pekerja usaha lain, dan orang luar", () => {
    const owner = me({ provider: { id: PROVIDER, provider_type: "BUSINESS", verification_status: "VERIFIED" } })
    expect(getApplyEligibility("authenticated", owner, PROVIDER)).toBe("member-here")
    const here = me({ worker: { id: "w", provider_profile_id: PROVIDER, is_owner: false } })
    expect(getApplyEligibility("authenticated", here, PROVIDER)).toBe("member-here")
    const elsewhere = me({ worker: { id: "w", provider_profile_id: OTHER, is_owner: false } })
    expect(getApplyEligibility("authenticated", elsewhere, PROVIDER)).toBe("member-elsewhere")
    const otherOwner = me({
      provider: { id: OTHER, provider_type: "INDIVIDUAL", verification_status: "VERIFIED" },
      worker: { id: "w", provider_profile_id: OTHER, is_owner: true },
    })
    expect(getApplyEligibility("authenticated", otherOwner, PROVIDER)).toBe("member-elsewhere")
    expect(getApplyEligibility("authenticated", me(), PROVIDER)).toBe("eligible")
  })
})

describe("formulir lamaran", () => {
  it("minimal satu jasa, nama 2 sampai 100, pengalaman kosong tidak dikirim", () => {
    expect(applyFormSchema.safeParse({ listing_ids: [], display_name: "Uji", experience_note: "" }).success).toBe(false)
    expect(applyFormSchema.safeParse({ listing_ids: [L1], display_name: " A ", experience_note: "" }).success).toBe(false)
    const parsed = applyFormSchema.parse({ listing_ids: [L1], display_name: "  Uji Pekerja  ", experience_note: "   " })
    expect(toApplicationInput(parsed)).toEqual({ listing_ids: [L1], display_name: "Uji Pekerja" })
    const withNote = applyFormSchema.parse({ listing_ids: [L1, L2], display_name: "Uji", experience_note: " 3 tahun " })
    expect(toApplicationInput(withNote)).toEqual({ listing_ids: [L1, L2], display_name: "Uji", experience_note: "3 tahun" })
  })

  it("422 listing_ids ke daftar centang, 409 ke atas formulir dengan kalimat pelamar", () => {
    const invalid = mapApplyError(new ApiError(422, "VALIDATION_ERROR", [{ path: "listing_ids", message: "x" }]))
    expect(invalid.fields.listing_ids).toMatch(/sudah tidak tayang/)
    expect(invalid.form).toBeNull()
    const conflict = mapApplyError(new ApiError(409, "WORKER_MEMBERSHIP_CONFLICT"))
    expect(conflict.form).toMatch(/menunggu keputusan pemilik/)
    expect(mapApplyError(new ApiError(409, "PROVIDER_STATE_CONFLICT")).form).toMatch(/tidak menerima pekerja/)
  })
})

describe("getWorkforceErrorMessage", () => {
  it("Keluarkan memakai kalimat pemilik, bukan kalimat memilih penanggung jawab", () => {
    expect(getWorkforceErrorMessage("WORKER_HAS_INFLIGHT_ORDER", "remove")).toMatch(/penanggung jawab atau pendamping/)
    expect(getWorkforceErrorMessage("WORKER_HAS_INFLIGHT_ORDER", "remove")).not.toBe(ERROR_MESSAGES.WORKER_HAS_INFLIGHT_ORDER)
    expect(getWorkforceErrorMessage("LISTING_HAS_NO_WORKER", "remove")).toMatch(/Petakan pekerja lain/)
    expect(getWorkforceErrorMessage("PROVIDER_HAS_NO_ACTIVE_WORKER", "assignments")).toMatch(/minimal satu pekerja aktif/)
  })

  it("kode tanpa kalimat khusus jatuh ke pesan umum", () => {
    expect(getWorkforceErrorMessage("RATE_LIMIT_EXCEEDED", "approve")).toBe(ERROR_MESSAGES.RATE_LIMIT_EXCEEDED)
  })
})
