import { describe, expect, it } from "vitest"
import type { Withdrawal } from "@/types/api/wallet"
import { ApiError } from "@/lib/api-error"
import { breakdown, canWithdraw, digitsOnly, mapWithdrawalError, maskedAccount, minimumAmount, toRequest, withdrawalFormSchema, lastAccount } from "./withdrawal"

// Angka di sini data uji, bukan nilai produksi: produksi membacanya dari GET /settings.
const limits = { withdrawal_min_amount: 50_000, withdrawal_admin_fee: 6_500, balance_available: 252_000 }
const valid = { amount: "100000", bank_code: "ID_BCA", bank_account_number: "1234567890", bank_account_name: "Uji" }
const errorsOf = (values: Record<string, string>, l = limits) => {
  const result = withdrawalFormSchema(l).safeParse(values)
  // Galat pertama per isian, sama seperti yang ditampilkan zodResolver.
  return result.success ? {} : Object.fromEntries(result.error.issues.reverse().map((i) => [i.path[0], i.message]))
}

describe("formulir Tarik saldo", () => {
  it("batas nominal: di bawah minimum ditolak, tepat minimum dan tepat saldo lolos, di atas saldo ditolak", () => {
    expect(errorsOf({ ...valid, amount: "49999" }).amount).toBe("Minimal Rp50.000.")
    expect(errorsOf({ ...valid, amount: "50000" })).toEqual({})
    expect(errorsOf({ ...valid, amount: "252000" })).toEqual({})
    expect(errorsOf({ ...valid, amount: "252001" }).amount).toBe("Melebihi saldo tersedia Rp252.000.")
    expect(errorsOf({ ...valid, amount: "" }).amount).toBe("Isi nominal yang ingin ditarik.")
  })

  it("minimum naik kalau biaya admin menghabiskan nominal minimum (net harus positif, D84)", () => {
    expect(minimumAmount({ withdrawal_min_amount: 5_000, withdrawal_admin_fee: 6_500 })).toBe(6_501)
    expect(errorsOf({ ...valid, amount: "6500" }, { withdrawal_min_amount: 5_000, withdrawal_admin_fee: 6_500, balance_available: 9_000 }).amount).toBe(
      "Minimal Rp6.501.",
    )
  })

  it("rekening: hanya digit, wajib bank dan nama", () => {
    expect(errorsOf({ ...valid, bank_account_number: "1234 5678" }).bank_account_number).toMatch(/hanya angka/)
    expect(errorsOf({ ...valid, bank_account_number: "1".repeat(41) }).bank_account_number).toMatch(/40 digit/)
    expect(errorsOf({ ...valid, bank_code: "" }).bank_code).toBe("Pilih bank tujuan.")
    expect(errorsOf({ ...valid, bank_account_name: "  " }).bank_account_name).toBe("Isi nama pemilik rekening.")
  })

  it("body hanya nominal dan rekening, tanpa biaya admin atau yang diterima (aturan web 2)", () => {
    expect(toRequest({ ...valid, bank_code: "ID_BCA", bank_account_name: " Uji " })).toEqual({
      amount: 100_000,
      bank_code: "ID_BCA",
      bank_account_number: "1234567890",
      bank_account_name: "Uji",
    })
  })

  it("rincian, isian nominal, dan rekening tersamar", () => {
    expect(breakdown(100_000, 6_500)).toEqual({ amount: 100_000, admin_fee: 6_500, net_amount: 93_500 })
    expect(breakdown(0, 6_500).net_amount).toBe(0)
    expect(digitsOnly("Rp 0100.000")).toBe("100000")
    expect(maskedAccount("ID_MANDIRI", "1234567890")).toBe("Mandiri ****7890")
    expect(canWithdraw({ ...limits, balance_available: 49_999 })).toBe(false)
    expect(canWithdraw({ ...limits, balance_available: 50_000 })).toBe(true)
  })

  it("galat nominal dari server jatuh di isian Nominal", () => {
    expect(mapWithdrawalError(new ApiError(422, "INSUFFICIENT_BALANCE"))).toEqual({ fields: { amount: "Saldo tersedia tidak cukup." }, form: null })
    expect(mapWithdrawalError(new ApiError(422, "VALIDATION_ERROR", [{ path: "bank_account_number", message: "x" }])).fields).toEqual({
      bank_account_number: "Periksa lagi nomor rekening.",
    })
  })
})

describe("lastAccount (H198)", () => {
  const row = (status: Withdrawal["status"], number: string): Withdrawal => ({
    id: number,
    amount: 100000,
    admin_fee: 2500,
    net_amount: 97500,
    bank_code: "ID_BCA",
    bank_account_number: number,
    bank_account_name: "Ni Made",
    status,
    failure_code: null,
    rejection_reason: null,
    reviewed_at: null,
    completed_at: null,
    reversed_at: null,
    created_at: "2026-12-01T00:00:00.000Z",
  })
  it("mengambil pencairan terbaru yang rekeningnya tidak bermasalah", () => {
    expect(lastAccount([row("FAILED", "111"), row("COMPLETED", "222"), row("REQUESTED", "333")])).toEqual({
      bank_code: "ID_BCA",
      bank_account_number: "222",
      bank_account_name: "Ni Made",
    })
    expect(lastAccount([row("DISBURSING", "444"), row("COMPLETED", "222")])?.bank_account_number).toBe("444")
  })
  it("tanpa riwayat atau semuanya bermasalah: kosong", () => {
    expect(lastAccount([])).toBeNull()
    expect(lastAccount([row("REJECTED", "1"), row("REVERSED", "2"), row("FAILED", "3")])).toBeNull()
  })
})
