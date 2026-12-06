// Nilai enum non-order dari packages/database/prisma/schema.prisma. packages/shared baru memuat
// enum order, jadi sementara ditulis di sini (tidak boleh mengubah shared dari feat/frontend).

export type MembershipStatus = "PENDING" | "ACTIVE" | "REJECTED" | "RESIGNED"
export type ListingStatus = "DRAFT" | "ACTIVE" | "INACTIVE" | "SUSPENDED"
export type TaxonomyRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "MERGED"
export type TaxonomyRequestType = "NEW_SUBCATEGORY" | "NEW_ATTRIBUTE" | "NEW_ATTRIBUTE_OPTION"
export type DisputeStatus = "OPEN" | "UNDER_REVIEW" | "RESOLVED_REFUND" | "RESOLVED_RELEASE" | "RESOLVED_PARTIAL" | "CLOSED"
export type WithdrawalStatus = "REQUESTED" | "APPROVED" | "DISBURSING" | "COMPLETED" | "REJECTED" | "FAILED" | "REVERSED"
export type RefundStatus = "REQUESTED" | "PROCESSING" | "COMPLETED" | "FAILED"
export type EmailDeliveryStatus = "PENDING" | "SENT" | "FAILED"
export type NotificationType =
  | "ORDER_STATUS"
  | "PAYMENT"
  | "WITHDRAWAL"
  | "KYC"
  | "DISPUTE"
  | "REVIEW"
  | "WORKER_APPLICATION"
  | "TAXONOMY_REQUEST"
  | "ACCOUNT"
  | "SYSTEM"
  | "ORDER_MESSAGE"
/** Usulan D369: peran penerima saat notifikasi dibuat. OFFERED_WORKER = pekerja yang ditawari order Sekarang. */
export type NotificationRecipientRole = "CLIENT" | "PROVIDER" | "WORKER" | "OFFERED_WORKER" | "ADMIN"
export type WalletTransactionType = "ESCROW_HOLD" | "ESCROW_RELEASE" | "WITHDRAWAL" | "WITHDRAWAL_REVERSAL" | "REFUND_DEDUCTION" | "ADJUSTMENT"
/** Kode channel Payouts v2 Xendit yang dilayani (D137, `PAYOUT_BANK_CODES` di wallets.schema.ts). */
export type PayoutBankCode = "ID_BCA" | "ID_BNI" | "ID_BRI" | "ID_MANDIRI" | "ID_PERMATA" | "ID_BSI"
