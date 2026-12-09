import { apiFetch } from "@/lib/api-client"
import type {
  AdminRefund,
  AdminReview,
  AdminWithdrawal,
  ApplicationDetail,
  ApplicationSummary,
  ProviderFigures,
  ProviderReportRow,
  RefundSyncResult,
  ReportData,
  RevenueFigures,
  RevenueRow,
  SettingDto,
  SettingsPatch,
  ResolveDisputeBody,
  TaxonomyDecisionBody,
  TaxonomyRequest,
  TransactionFigures,
  TransactionRow,
  TypeUpgradeRequest,
  WorkerFigures,
  WorkerReportRow,
  WithdrawalSyncResult,
} from "@/types/api/admin"
import type { AdminCategory, Attribute, Category, Subcategory } from "@/types/api/catalog"
import type { DisputeDto } from "@/types/api/dispute"
import type { TaxonomyRequestStatus, TaxonomyRequestType } from "@/types/api/enums"
import type { ProviderVerificationStatus } from "@/types/api/auth"
import type { Withdrawal } from "@/types/api/wallet"

export const ADMIN_PAGE_SIZE = 20

const id = (value: string) => encodeURIComponent(value)
const post = <T>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: "POST", ...(body === undefined ? {} : { body: JSON.stringify(body) }) }).then((r) => r.data)

export type AdminQueue = "disputes" | "withdrawals" | "refunds" | "provider-applications" | "type-upgrade-requests"

/** Jumlah antrean untuk Ringkasan: satu baris saja, angkanya dari `meta.total`. */
export async function countQueue(queue: AdminQueue, status: string | null): Promise<number> {
  const result = await apiFetch<unknown[]>(`/admin/${queue}`, { query: { status, limit: 1 } })
  return result.meta?.total ?? result.data.length
}

const list = <T>(path: string, status: string | null, page: number) =>
  apiFetch<T[]>(path, { query: { status, page, limit: ADMIN_PAGE_SIZE } })

export const listDisputes = (status: string | null, page: number) => list<DisputeDto>("/admin/disputes", status, page)
export const reviewDispute = (disputeId: string) => post<DisputeDto>(`/admin/disputes/${id(disputeId)}/review`)
export const resolveDispute = (disputeId: string, body: ResolveDisputeBody) => post<DisputeDto>(`/admin/disputes/${id(disputeId)}/resolve`, body)

export const listWithdrawals = (status: string | null, page: number) => list<AdminWithdrawal>("/admin/withdrawals", status, page)
export const approveWithdrawal = (withdrawalId: string) => post<Withdrawal>(`/admin/withdrawals/${id(withdrawalId)}/approve`)
export const rejectWithdrawal = (withdrawalId: string, reason: string) =>
  post<Withdrawal>(`/admin/withdrawals/${id(withdrawalId)}/reject`, { rejection_reason: reason })
export const syncWithdrawal = (withdrawalId: string) => post<WithdrawalSyncResult>(`/admin/withdrawals/${id(withdrawalId)}/sync`)

// H202, usulan D375: antrean pengembalian dana. Body complete hanya catatan transfer (D136 no. 2, usulan D142).
export const listRefunds = (status: string | null, page: number) => list<AdminRefund>("/admin/refunds", status, page)
export const completeRefund = (refundId: string, note: string) =>
  post<AdminRefund>(`/admin/refunds/${id(refundId)}/complete`, { completion_note: note })
export const syncRefund = (refundId: string) => post<RefundSyncResult>(`/admin/refunds/${id(refundId)}/sync`)

export const listApplications = (status: ProviderVerificationStatus, page: number) =>
  list<ApplicationSummary>("/admin/provider-applications", status, page)
export const getApplication = async (profileId: string) =>
  (await apiFetch<ApplicationDetail>(`/admin/provider-applications/${id(profileId)}`)).data
export const approveApplication = (profileId: string) => post<unknown>(`/admin/provider-applications/${id(profileId)}/approve`)
export const rejectApplication = (profileId: string, reason: string) =>
  post<unknown>(`/admin/provider-applications/${id(profileId)}/reject`, { reason })

export const listTypeUpgrades = (page: number) => list<TypeUpgradeRequest>("/admin/type-upgrade-requests", null, page)
export const decideTypeUpgrade = (profileId: string, body: { decision: "APPROVED" } | { decision: "REJECTED"; reason: string }) =>
  apiFetch<unknown>(`/admin/type-upgrade-requests/${id(profileId)}`, { method: "PATCH", body: JSON.stringify(body) }).then((r) => r.data)

// W7b: katalog. GET admin memuat yang nonaktif; GET publik tidak.
const send = <T>(method: "POST" | "PATCH", path: string, body: unknown) =>
  apiFetch<T>(path, { method, body: JSON.stringify(body) }).then((r) => r.data)

export const getCatalog = async () => (await apiFetch<AdminCategory[]>("/admin/catalog")).data
export const createCategory = (body: Record<string, unknown>) => send<Category>("POST", "/admin/categories", body)
export const updateCategory = (categoryId: string, body: Record<string, unknown>) =>
  send<Category>("PATCH", `/admin/categories/${id(categoryId)}`, body)
export const createSubcategory = (body: Record<string, unknown>) => send<Subcategory>("POST", "/admin/subcategories", body)
export const updateSubcategory = (subcategoryId: string, body: Record<string, unknown>) =>
  send<Subcategory>("PATCH", `/admin/subcategories/${id(subcategoryId)}`, body)
export const createAttribute = (subcategoryId: string, body: Record<string, unknown>) =>
  send<Attribute>("POST", `/admin/subcategories/${id(subcategoryId)}/attributes`, body)
export const updateAttribute = (subcategoryId: string, attributeId: string, body: Record<string, unknown>) =>
  send<Attribute>("PATCH", `/admin/subcategories/${id(subcategoryId)}/attributes/${id(attributeId)}`, body)

export const listTaxonomyRequests = (status: TaxonomyRequestStatus | null, type: TaxonomyRequestType | null, page: number) =>
  apiFetch<TaxonomyRequest[]>("/admin/taxonomy-requests", { query: { status, request_type: type, page, limit: ADMIN_PAGE_SIZE } })
export const decideTaxonomyRequest = (requestId: string, body: TaxonomyDecisionBody) =>
  send<TaxonomyRequest>("PATCH", `/admin/taxonomy-requests/${id(requestId)}`, body)

// W7b tahap 2: ulasan. Filter is_visible kosong = semua ulasan.
export const listReviews = (isVisible: boolean | null, listingId: string | null, page: number) =>
  apiFetch<AdminReview[]>("/admin/reviews", {
    query: { is_visible: isVisible === null ? null : String(isVisible), listing_id: listingId, page, limit: ADMIN_PAGE_SIZE },
  })
export const setReviewVisibility = (reviewId: string, isVisible: boolean) =>
  send<AdminReview>("PATCH", `/admin/reviews/${id(reviewId)}/visibility`, { is_visible: isVisible })

// Laporan (D180, D200): from dan to hari kalender WITA inklusif.
export interface ReportPeriodQuery {
  from: string
  to: string
}
export interface ReportResults {
  transactions: ReportData<TransactionRow, TransactionFigures>
  revenue: ReportData<RevenueRow, RevenueFigures>
  providers: ReportData<ProviderReportRow, ProviderFigures>
  workers: ReportData<WorkerReportRow, WorkerFigures>
}
export type ReportKind = keyof ReportResults

/** Penyedia dan pekerja terpaginasi (`meta.total` = jumlah entitas); transaksi dan pendapatan satu baris per hari. */
export const getReport = <K extends ReportKind>(kind: K, period: ReportPeriodQuery, page: number) =>
  apiFetch<ReportResults[K]>(`/admin/reports/${kind}`, {
    query: { from: period.from, to: period.to, ...(kind === "providers" || kind === "workers" ? { page, limit: ADMIN_PAGE_SIZE } : {}) },
  })

// Parameter sistem (D181, D198, D199): satu PATCH atomik untuk seluruh perubahan.
export const getSettings = async () => (await apiFetch<SettingDto[]>("/admin/settings")).data
export const patchSettings = (patch: SettingsPatch) => send<SettingDto[]>("PATCH", "/admin/settings", patch)
