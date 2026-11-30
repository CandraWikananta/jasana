import { apiFetch } from "@/lib/api-client"
import type { Wallet, WalletTransaction, Withdrawal, WithdrawalRequest } from "@/types/api/wallet"

export const WALLET_PAGE_SIZE = 20

export async function getWallet(): Promise<Wallet> {
  return (await apiFetch<Wallet>("/providers/me/wallet")).data
}

export function listWalletTransactions(page: number) {
  return apiFetch<WalletTransaction[]>("/providers/me/wallet/transactions", { query: { page, limit: WALLET_PAGE_SIZE } })
}

export function listWithdrawals(page: number) {
  return apiFetch<Withdrawal[]>("/providers/me/withdrawals", { query: { page, limit: WALLET_PAGE_SIZE } })
}

/** Body hanya nominal dan rekening; biaya admin dan yang diterima dihitung server (D84, aturan web 2). */
export async function requestWithdrawal(body: WithdrawalRequest): Promise<Withdrawal> {
  return (await apiFetch<Withdrawal>("/providers/me/withdrawals", { method: "POST", body: JSON.stringify(body) })).data
}
