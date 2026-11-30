import { apiFetch } from "@/lib/api-client"
import type {
  AdminWithdrawal,
  ApplicationDetail,
  ApplicationSummary,
  ResolveDisputeBody,
  TypeUpgradeRequest,
  WithdrawalSyncResult,
} from "@/types/api/admin"
import type { DisputeDto } from "@/types/api/dispute"
import type { ProviderVerificationStatus } from "@/types/api/auth"
import type { Withdrawal } from "@/types/api/wallet"

export const ADMIN_PAGE_SIZE = 20

const id = (value: string) => encodeURIComponent(value)
const post = <T>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: "POST", ...(body === undefined ? {} : { body: JSON.stringify(body) }) }).then((r) => r.data)

export type AdminQueue = "disputes" | "withdrawals" | "provider-applications" | "type-upgrade-requests"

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
