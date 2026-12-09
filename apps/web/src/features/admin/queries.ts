"use client"

import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query"
import { qk } from "@/lib/query-keys"
import type { ResolveDisputeBody, SettingsPatch, TaxonomyDecisionBody } from "@/types/api/admin"
import type { ProviderVerificationStatus } from "@/types/api/auth"
import type { TaxonomyRequestStatus, TaxonomyRequestType } from "@/types/api/enums"
import {
  approveApplication,
  approveWithdrawal,
  countQueue,
  createAttribute,
  createCategory,
  createSubcategory,
  decideTaxonomyRequest,
  getReport,
  getSettings,
  listReviews,
  patchSettings,
  setReviewVisibility,
  type ReportKind,
  type ReportPeriodQuery,
  getCatalog,
  listTaxonomyRequests,
  updateAttribute,
  updateCategory,
  updateSubcategory,
  decideTypeUpgrade,
  getApplication,
  listApplications,
  completeRefund,
  listDisputes,
  listRefunds,
  listTypeUpgrades,
  listWithdrawals,
  rejectApplication,
  rejectWithdrawal,
  resolveDispute,
  reviewDispute,
  syncRefund,
  syncWithdrawal,
  type AdminQueue,
} from "./api"

export const useQueueCount = (queue: AdminQueue, status: string | null) =>
  useQuery({ queryKey: qk.admin.count(queue, status), queryFn: () => countQueue(queue, status) })

const page = { placeholderData: keepPreviousData } as const

export const useAdminDisputes = (status: string | null, p: number) =>
  useQuery({ queryKey: qk.admin.disputes(status, p), queryFn: () => listDisputes(status, p), ...page })
export const useAdminWithdrawals = (status: string | null, p: number) =>
  useQuery({ queryKey: qk.admin.withdrawals(status, p), queryFn: () => listWithdrawals(status, p), ...page })
export const useAdminRefunds = (status: string | null, p: number) =>
  useQuery({ queryKey: qk.admin.refunds(status, p), queryFn: () => listRefunds(status, p), ...page })
export const useApplications = (status: ProviderVerificationStatus, p: number) =>
  useQuery({ queryKey: qk.admin.applications(status, p), queryFn: () => listApplications(status, p), ...page })
export const useTypeUpgrades = (p: number) => useQuery({ queryKey: qk.admin.typeUpgrades(p), queryFn: () => listTypeUpgrades(p), ...page })

/** Signed URL dokumen e-KYC berumur pendek: dibuang begitu Sheet ditutup (gcTime 0), seperti useDispute. */
export const useApplication = (id: string | null) =>
  useQuery({ queryKey: qk.admin.application(id ?? ""), queryFn: () => getApplication(id!), enabled: id !== null, gcTime: 0 })

/**
 * Tanpa optimistic update (aturan web 4): setelah server menjawab, seluruh antrean admin dan detail komplain
 * diambil ulang. Detail pesanan ikut, karena putusan komplain memindahkan order ke SETTLED atau REFUNDED.
 */
function useAdminMutation<A extends unknown[], R>(fn: (...args: A) => Promise<R>, extraKeys: readonly QueryKey[] = []) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (args: A) => fn(...args),
    // onSettled: approve yang dibalas 502 tetap mengubah baris (APPROVED + failure_code, D138).
    onSettled: () =>
      Promise.all(
        [qk.admin.all, ["disputes"], qk.orders.all, ...extraKeys].map((queryKey) => client.invalidateQueries({ queryKey })),
      ),
  })
}

export const useReviewDispute = () => useAdminMutation((id: string) => reviewDispute(id))
export const useResolveDispute = () => useAdminMutation((id: string, body: ResolveDisputeBody) => resolveDispute(id, body))
export const useApproveWithdrawal = () => useAdminMutation((id: string) => approveWithdrawal(id))
export const useRejectWithdrawal = () => useAdminMutation((id: string, reason: string) => rejectWithdrawal(id, reason))
export const useSyncWithdrawal = () => useAdminMutation((id: string) => syncWithdrawal(id))
// Pengembalian dana yang selesai bisa memindahkan order ke REFUNDED (H202): qk.orders.all ikut lewat useAdminMutation.
export const useCompleteRefund = () => useAdminMutation((id: string, note: string) => completeRefund(id, note))
export const useSyncRefund = () => useAdminMutation((id: string) => syncRefund(id))
export const useApproveApplication = () => useAdminMutation((id: string) => approveApplication(id))
export const useRejectApplication = () => useAdminMutation((id: string, reason: string) => rejectApplication(id, reason))
export const useDecideTypeUpgrade = () =>
  useAdminMutation((id: string, reason: string | null) => decideTypeUpgrade(id, reason === null ? { decision: "APPROVED" } : { decision: "REJECTED", reason }))

// W7b: katalog. Cache katalog publik (kategori di /cari, atribut di formulir pesan) ikut disegarkan.
const CATALOG_KEYS = [qk.categories, ["subcategories"]] as const

export const useAdminCatalog = () => useQuery({ queryKey: qk.admin.catalog, queryFn: getCatalog })
export const useSaveCategory = () =>
  useAdminMutation(
    (categoryId: string | null, body: Record<string, unknown>) => (categoryId ? updateCategory(categoryId, body) : createCategory(body)),
    CATALOG_KEYS,
  )
export const useSaveSubcategory = () =>
  useAdminMutation(
    (subcategoryId: string | null, body: Record<string, unknown>) =>
      subcategoryId ? updateSubcategory(subcategoryId, body) : createSubcategory(body),
    CATALOG_KEYS,
  )
export const useSaveAttribute = () =>
  useAdminMutation(
    (subcategoryId: string, attributeId: string | null, body: Record<string, unknown>) =>
      attributeId ? updateAttribute(subcategoryId, attributeId, body) : createAttribute(subcategoryId, body),
    CATALOG_KEYS,
  )

export const useTaxonomyRequests = (status: TaxonomyRequestStatus | null, type: TaxonomyRequestType | null, p: number) =>
  useQuery({ queryKey: qk.admin.taxonomy(status, type, p), queryFn: () => listTaxonomyRequests(status, type, p), ...page })
export const useDecideTaxonomyRequest = () =>
  useAdminMutation((id: string, body: TaxonomyDecisionBody) => decideTaxonomyRequest(id, body), CATALOG_KEYS)

// W7b tahap 2: ulasan. Rating jasa dan penyedia dihitung ulang server, jadi cache jasa publik ikut disegarkan.
export const useAdminReviews = (visible: boolean | null, listingId: string | null, p: number) =>
  useQuery({ queryKey: qk.admin.reviews(visible, listingId, p), queryFn: () => listReviews(visible, listingId, p), ...page })
export const useSetReviewVisibility = () =>
  useAdminMutation((id: string, isVisible: boolean) => setReviewVisibility(id, isVisible), [qk.listings.all])

/** Laporan per periode WITA. Tanpa placeholder: angka periode lama tidak boleh tampil di bawah judul periode baru. */
export const useReport = <K extends ReportKind>(kind: K, period: ReportPeriodQuery | null, p = 1) =>
  useQuery({
    queryKey: qk.admin.report(kind, period?.from ?? "", period?.to ?? "", p),
    queryFn: () => getReport(kind, period!, p),
    enabled: period !== null,
  })

export const useAdminSettings = () => useQuery({ queryKey: qk.admin.settings, queryFn: getSettings })
/** Satu PATCH atomik (D199). Parameter publik (usulan D332) ikut disegarkan. */
export const usePatchSettings = () => useAdminMutation((patch: SettingsPatch) => patchSettings(patch), [qk.publicSettings])
