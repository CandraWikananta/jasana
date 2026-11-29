import { describe, expect, it } from "vitest"
import { disputeCategoriesFor, DISPUTE_CATEGORY_LABEL } from "@/lib/enum-labels"
import { evidenceLeft, isAcceptedEvidence } from "./evidence"

describe("isAcceptedEvidence", () => {
  it("JPEG, PNG, PDF lolos; jenis lain ditolak; tanpa MIME jatuh ke ekstensi", () => {
    expect(isAcceptedEvidence({ name: "a.jpg", type: "image/jpeg" })).toBe(true)
    expect(isAcceptedEvidence({ name: "a.png", type: "image/png" })).toBe(true)
    expect(isAcceptedEvidence({ name: "a.pdf", type: "application/pdf" })).toBe(true)
    expect(isAcceptedEvidence({ name: "a.gif", type: "image/gif" })).toBe(false)
    expect(isAcceptedEvidence({ name: "a.exe", type: "application/x-msdownload" })).toBe(false)
    expect(isAcceptedEvidence({ name: "FOTO.JPEG", type: "" })).toBe(true)
    expect(isAcceptedEvidence({ name: "a.heic", type: "" })).toBe(false)
  })
})

describe("evidenceLeft", () => {
  const ev = (by: string) => ({ uploaded_by_user_id: by }) as never
  it("menghitung hanya bukti milik pemanggil, tidak negatif", () => {
    expect(evidenceLeft({ evidences: [] }, "u")).toBe(5)
    expect(evidenceLeft({ evidences: [ev("u"), ev("u"), ev("lain")] }, "u")).toBe(3)
    expect(evidenceLeft({ evidences: Array.from({ length: 6 }, () => ev("u")) }, "u")).toBe(0)
  })
})

describe("kategori komplain", () => {
  it("setiap kategori berlabel; tiap pihak tidak ditawari ketidakhadirannya sendiri", () => {
    expect(Object.values(DISPUTE_CATEGORY_LABEL).every(Boolean)).toBe(true)
    expect(disputeCategoriesFor("CLIENT")).not.toContain("CLIENT_NO_SHOW")
    expect(disputeCategoriesFor("CLIENT")).toContain("PROVIDER_NO_SHOW")
    expect(disputeCategoriesFor("PROVIDER")).not.toContain("PROVIDER_NO_SHOW")
    expect(disputeCategoriesFor("PROVIDER")).toHaveLength(5)
  })
})
