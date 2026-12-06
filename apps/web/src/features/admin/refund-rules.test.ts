import { describe, expect, it } from "vitest"
import type { RefundStatus } from "@/types/api/enums"
import { noteError, refundActions } from "./refund-rules"

const r = (status: RefundStatus, payment_method: string | null) => ({ status, payment_method })

describe("refundActions (D140, completeManually dan syncRefund)", () => {
  it("REQUESTED lewat API menunggu gateway: periksa status, tidak boleh manual (uang bisa kembali dua kali)", () => {
    expect(refundActions(r("REQUESTED", "EWALLET"))).toEqual({ canComplete: false, canSync: true, hint: "gateway" })
    expect(refundActions(r("REQUESTED", "FAKE"))).toEqual({ canComplete: false, canSync: true, hint: "gateway" })
  })

  it("REQUESTED non-API perlu transfer manual", () => {
    for (const method of ["BANK_TRANSFER", "QR_CODE", "CREDIT_CARD", "RETAIL_OUTLET", null]) {
      expect(refundActions(r("REQUESTED", method)), String(method)).toEqual({ canComplete: true, canSync: false, hint: "manual" })
    }
  })

  it("PROCESSING hanya diperiksa, FAILED hanya manual, apa pun metodenya", () => {
    expect(refundActions(r("PROCESSING", "FAKE"))).toEqual({ canComplete: false, canSync: true, hint: "gateway" })
    expect(refundActions(r("PROCESSING", "BANK_TRANSFER"))).toEqual({ canComplete: false, canSync: true, hint: "gateway" })
    expect(refundActions(r("FAILED", "EWALLET"))).toEqual({ canComplete: true, canSync: false, hint: "manual" })
    expect(refundActions(r("FAILED", "BANK_TRANSFER"))).toEqual({ canComplete: true, canSync: false, hint: "manual" })
  })

  it("COMPLETED tanpa aksi", () => {
    expect(refundActions(r("COMPLETED", "FAKE"))).toEqual({ canComplete: false, canSync: false, hint: null })
  })
})

describe("noteError", () => {
  it("wajib dan minimal 5 karakter setelah dipangkas", () => {
    expect(noteError("   ")).toMatch(/Tulis catatan transfer/)
    expect(noteError(" abcd ")).toBe("Catatan minimal 5 karakter")
    expect(noteError("TRF 123")).toBeNull()
  })
})
