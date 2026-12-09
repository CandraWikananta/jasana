"use client"

import { toast } from "sonner"
import { ErrorState } from "@/components/shared/error-state"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { StatusBanner } from "@/components/shared/status-banner"
import { Skeleton } from "@/components/ui/skeleton"
import { PublicProfileLink } from "@/features/providers/components/public-profile-link"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import type { ProviderDetail } from "@/types/api/provider"
import { updateMyProvider } from "../api"
import { useMyProvider, useRefreshProvider } from "../queries"
import { changesServiceArea, toBusinessFormValues, toProfilePatch } from "../schemas"
import { BusinessForm } from "./business-form"
import { TypeUpgradeSection } from "./type-upgrade-section"

/**
 * /usaha/profil (PRD Frontend 4.2, W4a). Hanya untuk usaha VERIFIED (PATCH /providers/me dan type-upgrade
 * memakai requireProvider); yang belum terverifikasi tertahan ProviderStatusGate dan mengubah datanya lewat
 * apply ulang di /usaha/daftar. Formulir di dalam ResetOnLeave (D263, D284).
 */
export function ProviderProfilePage() {
  return (
    <ResetOnLeave>
      <ProfileView />
    </ResetOnLeave>
  )
}

function ProfileView() {
  const provider = useMyProvider()

  return (
    <div className="flex w-full flex-col gap-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h1 font-bold text-balance">Profil usaha</h1>
        <PublicProfileLink />
      </header>
      {provider.isPending ? (
        <div className="flex max-w-2xl flex-col gap-6" aria-busy="true" aria-label="Memuat profil usaha">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-72 w-full rounded-lg" />
        </div>
      ) : provider.isError || !provider.data ? (
        <ErrorState
          message={getErrorMessage(provider.error instanceof ApiError ? provider.error.code : "NOT_FOUND")}
          onRetry={() => void provider.refetch()}
        />
      ) : (
        <Loaded provider={provider.data} />
      )}
    </div>
  )
}

const formKey = (p: ProviderDetail) =>
  JSON.stringify([p.business_name, p.bio, p.base_address, p.base_latitude, p.base_longitude, p.service_radius_km])

function Loaded({ provider }: { provider: ProviderDetail }) {
  const refresh = useRefreshProvider()

  return (
    <div className="grid gap-10 xl:grid-cols-5 xl:items-start">
      <section aria-labelledby="judul-data-usaha" className="flex min-w-0 flex-col gap-5 xl:col-span-3">
        <h2 id="judul-data-usaha" className="text-h2 font-semibold">
          Data usaha
        </h2>
        {/* key: formulir dibentuk ulang dari nilai server setelah tersimpan atau berubah di tab lain, tapi tidak
            saat yang berubah hanya pengajuan naik tipe, supaya isian yang belum disimpan tidak hilang. */}
        <BusinessForm
          key={formKey(provider)}
          ariaLabel="Data usaha"
          chooseType={false}
          submitOnlyWhenDirty
          defaultValues={toBusinessFormValues(provider)}
          submitLabel="Simpan perubahan"
          pendingLabel="Menyimpan…"
          areaNote={
            <StatusBanner tone="info" title="Lokasi basis dan radius menentukan siapa yang menemukan jasamu">
              <p>
                Perubahan langsung berlaku di pencarian dan untuk pesanan baru. Pesanan yang sudah dibuat tidak terpengaruh.
              </p>
            </StatusBanner>
          }
          onSubmit={async (values, point) => {
            const patch = toProfilePatch(values, point, provider)
            if (Object.keys(patch).length === 0) {
              toast("Belum ada perubahan untuk disimpan.")
              return
            }
            await updateMyProvider(patch)
            await refresh()
            toast.success(changesServiceArea(patch) ? "Profil usaha disimpan. Area layananmu sudah diperbarui." : "Profil usaha disimpan.")
          }}
        />
      </section>
      <TypeUpgradeSection provider={provider} />
    </div>
  )
}
