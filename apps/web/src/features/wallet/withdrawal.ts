import { z } from "zod"
import { mapFormError, type FormErrorView } from "@/features/auth/schemas"
import type { ApiError } from "@/lib/api-error"
import { BANK_LABEL } from "@/lib/enum-labels"
import { formatRupiah } from "@/lib/format"
import type { PayoutBankCode } from "@/types/api/enums"
import type { PublicSettings, Withdrawal, WithdrawalRequest } from "@/types/api/wallet"

// Formulir Tarik saldo (PRD Frontend 5.11, D84). Minimum dan biaya admin dari GET /settings (usulan D332),
// saldo dari GET /providers/me/wallet; tidak ada angka yang ditulis di sini (aturan web 6). Pemeriksaan di
// client hanya untuk kenyamanan, server tetap penentu (WITHDRAWAL_BELOW_MINIMUM, INSUFFICIENT_BALANCE).

export const BANK_CODES = Object.keys(BANK_LABEL) as PayoutBankCode[]

export type WithdrawalLimits = Pick<PublicSettings, "withdrawal_min_amount" | "withdrawal_admin_fee"> & { balance_available: number }

/** Nominal terendah yang diterima server: minimum, dan masih menyisakan uang setelah biaya admin. */
export const minimumAmount = (l: Pick<WithdrawalLimits, "withdrawal_min_amount" | "withdrawal_admin_fee">) =>
  Math.max(l.withdrawal_min_amount, l.withdrawal_admin_fee + 1)

export const canWithdraw = (l: WithdrawalLimits) => l.balance_available >= minimumAmount(l)

/** Isian nominal disimpan sebagai digit; tampilannya diformat (DS 6.1b). */
export const digitsOnly = (value: string) => value.replace(/\D/g, "").replace(/^0+(?=\d)/, "")
export const amountOf = (digits: string) => (digits === "" ? 0 : Number(digits))

export function withdrawalFormSchema(l: WithdrawalLimits) {
  const min = minimumAmount(l)
  return z.object({
    amount: z
      .string()
      .min(1, "Isi nominal yang ingin ditarik.")
      .refine((v) => amountOf(v) >= min, `Minimal ${formatRupiah(min)}.`)
      .refine((v) => amountOf(v) <= l.balance_available, `Melebihi saldo tersedia ${formatRupiah(l.balance_available)}.`),
    bank_code: z.enum(BANK_CODES as [PayoutBankCode, ...PayoutBankCode[]], { message: "Pilih bank tujuan." }),
    bank_account_number: z
      .string()
      .trim()
      .min(1, "Isi nomor rekening.")
      .max(40, "Nomor rekening paling panjang 40 digit.")
      .regex(/^\d+$/, "Nomor rekening hanya angka, tanpa spasi atau tanda baca."),
    bank_account_name: z.string().trim().min(1, "Isi nama pemilik rekening.").max(150, "Nama paling panjang 150 karakter."),
  })
}
export type WithdrawalFormValues = z.infer<ReturnType<typeof withdrawalFormSchema>>

export const toRequest = (v: WithdrawalFormValues): WithdrawalRequest => ({
  amount: amountOf(v.amount),
  bank_code: v.bank_code,
  bank_account_number: v.bank_account_number.trim(),
  bank_account_name: v.bank_account_name.trim(),
})

/** Rincian sebelum konfirmasi. Biaya admin flat dari server; yang diterima tidak pernah dikirim (aturan web 2). */
export function breakdown(amount: number, adminFee: number) {
  return { amount, admin_fee: adminFee, net_amount: Math.max(0, amount - adminFee) }
}

/** `BCA ****7890`. Nomor penuh tidak ditampilkan di riwayat. */
export type AccountPrefill = Pick<Withdrawal, "bank_code" | "bank_account_number" | "bank_account_name">

// Pencairan yang ditolak admin, gagal dikirim bank, atau dikembalikan bisa jadi karena rekeningnya salah.
const UNTRUSTED_ACCOUNT = new Set<Withdrawal["status"]>(["REJECTED", "FAILED", "REVERSED"])

/**
 * Usulan D397 (H198): rekening dari pencairan terbaru yang tidak REJECTED, FAILED, atau REVERSED. `rows` urut
 * terbaru dulu seperti GET /providers/me/withdrawals. Nominal tidak pernah diisi. Tidak ada yang cocok = null.
 */
export function lastAccount(rows: readonly Withdrawal[]): AccountPrefill | null {
  const row = rows.find((w) => !UNTRUSTED_ACCOUNT.has(w.status) && BANK_CODES.includes(w.bank_code))
  return row ? { bank_code: row.bank_code, bank_account_number: row.bank_account_number, bank_account_name: row.bank_account_name } : null
}

export const maskedAccount = (bank: PayoutBankCode, number: string) => `${BANK_LABEL[bank]} ****${number.slice(-4)}`

type Field = keyof WithdrawalFormValues

const FIELD_MESSAGES: Record<Field, string> = {
  amount: "Periksa lagi nominalnya.",
  bank_code: "Pilih bank tujuan.",
  bank_account_number: "Periksa lagi nomor rekening.",
  bank_account_name: "Periksa lagi nama pemilik rekening.",
}

/** 422 ke isian. Dua kode bisnis soal nominal ditaruh di isian Nominal, bukan di atas formulir. */
export function mapWithdrawalError(error: ApiError): FormErrorView<Field> {
  if (error.code === "WITHDRAWAL_BELOW_MINIMUM" || error.code === "INSUFFICIENT_BALANCE") {
    return { fields: { amount: error.message }, form: null }
  }
  return mapFormError<Field>(
    error,
    { amount: "amount", bank_code: "bank_code", bank_account_number: "bank_account_number", bank_account_name: "bank_account_name" },
    (field) => FIELD_MESSAGES[field],
  )
}
