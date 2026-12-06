import type { PayoutBankCode, WalletTransactionType, WithdrawalStatus } from "./enums"

// Bentuk JSON modul wallets (apps/api/src/modules/wallets). Uang integer rupiah.

/** GET /providers/me/wallet */
export interface Wallet {
  balance_available: number
  balance_pending: number
  currency: string
}

/** GET /providers/me/wallet/transactions, terbaru dulu. */
export interface WalletTransaction {
  id: string
  order_id: string | null
  /** Usulan D332. */
  order_number: string | null
  withdrawal_id: string | null
  type: WalletTransactionType
  amount_available_delta: number
  amount_pending_delta: number
  balance_available_after: number
  balance_pending_after: number
  /** Teks bebas server, tidak ditampilkan. */
  description: string | null
  created_at: string
}

/** POST dan GET /providers/me/withdrawals */
export interface Withdrawal {
  id: string
  amount: number
  admin_fee: number
  net_amount: number
  bank_code: PayoutBankCode
  bank_account_number: string
  bank_account_name: string
  status: WithdrawalStatus
  failure_code: string | null
  rejection_reason: string | null
  reviewed_at: string | null
  completed_at: string | null
  reversed_at: string | null
  created_at: string
}

/** Body POST /providers/me/withdrawals. Tanpa admin_fee dan net_amount (aturan web 2, D84). */
export interface WithdrawalRequest {
  amount: number
  bank_code: PayoutBankCode
  bank_account_number: string
  bank_account_name: string
}

/** GET /settings, publik (usulan D332). */
export interface PublicSettings {
  withdrawal_min_amount: number
  withdrawal_admin_fee: number
  order_message_max_length: number
  dispute_evidence_max_size_mb: number
  kyc_document_max_size_mb: number
  /** Batas butir FAQ aktif per jasa (usulan D357). */
  listing_faq_max_items: number
}
