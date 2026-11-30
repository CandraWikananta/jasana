"use client"

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { qk } from "@/lib/query-keys"
import type { WithdrawalRequest } from "@/types/api/wallet"
import { getWallet, listWalletTransactions, listWithdrawals, requestWithdrawal } from "./api"

/** Saldo usaha. Dipakai halaman saldo dan kartu dashboard, jadi satu permintaan untuk keduanya. */
export function useWallet() {
  return useQuery({ queryKey: qk.wallet, queryFn: getWallet })
}

export function useWalletTransactions(page: number) {
  return useQuery({ queryKey: qk.walletTransactions(page), queryFn: () => listWalletTransactions(page), placeholderData: keepPreviousData })
}

export function useWithdrawals(page: number) {
  return useQuery({ queryKey: qk.withdrawals(page), queryFn: () => listWithdrawals(page), placeholderData: keepPreviousData })
}

/** Tanpa optimistic update (aturan web 4): saldo, riwayat, dan pencairan diambil ulang dari server. */
export function useRequestWithdrawal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: WithdrawalRequest) => requestWithdrawal(body),
    onSuccess: () => client.invalidateQueries({ queryKey: qk.wallet }),
  })
}
