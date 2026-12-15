"use client"

import { useQueryClient } from "@tanstack/react-query"
import { ChevronLeft } from "lucide-react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { ErrorState } from "@/components/shared/error-state"
import { LINK_CLASS } from "@/components/shared/link-class"
import { NotFoundView } from "@/components/shared/not-found-view"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { Skeleton } from "@/components/ui/skeleton"
import { ApiError } from "@/lib/api-error"
import { getErrorMessage } from "@/lib/error-messages"
import { qk } from "@/lib/query-keys"
import { cn } from "@/lib/utils"
import type { AddressDto } from "@/types/api/address"
import { ADDRESSES_HREF, addressReturn } from "../address-return"
import { useAddresses } from "../queries"
import { AddressForm } from "./address-form"

/** /akun/alamat/baru (usulan D429). `next` dari formulir pesan membawa pengguna kembali ke sana. */
export function NewAddressPage() {
  const back = addressReturn(useSearchParams().get("next"))
  return (
    <AddressPage title="Tambah alamat" back={back}>
      <FormCard address={null} backHref={back.href} />
    </AddressPage>
  )
}

/** /akun/alamat/[id]/ubah. Tidak ada endpoint per alamat, jadi alamatnya dicari di daftar. */
export function EditAddressPage({ id }: { id: string }) {
  const { data, error, isPending, refetch } = useAddresses()
  const back = addressReturn(null)
  const address = data?.find((a) => a.id === id)

  if (data && !address) {
    return (
      <NotFoundView
        title="Alamat tidak ditemukan"
        description="Alamat ini sudah dihapus atau tautannya salah."
        href={ADDRESSES_HREF}
        actionLabel="Lihat alamat tersimpan"
      />
    )
  }
  return (
    <AddressPage title="Ubah alamat" back={back}>
      {address ? (
        <FormCard address={address} backHref={back.href} />
      ) : isPending ? (
        <FormSkeleton />
      ) : (
        <ErrorState message={getErrorMessage(error instanceof ApiError ? error.code : null)} onRetry={() => void refetch()} />
      )}
    </AddressPage>
  )
}

function AddressPage({ title, back, children }: { title: string; back: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-4">
        <h1 className="text-h1 font-bold">{title}</h1>
        {/* Letak dan area sentuh sama dengan /akun/alamat. */}
        <Link href={back.href} className={cn(LINK_CLASS, "-my-3 inline-flex items-center gap-1 py-3 text-sm")}>
          <ChevronLeft aria-hidden className="-ml-1 size-4" />
          {back.label}
        </Link>
      </div>
      {children}
    </div>
  )
}

const CARD = "max-w-2xl rounded-lg border border-border bg-card p-4 md:p-6"

function FormCard({ address, backHref }: { address: AddressDto | null; backHref: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  // "all": daftar di halaman lain sedang tidak terpasang, tetapi harus sudah baru saat halaman itu tampil lagi.
  const reload = () => queryClient.invalidateQueries({ queryKey: qk.addresses, refetchType: "all" })

  return (
    <ResetOnLeave>
      <div className={CARD}>
        <AddressForm
          address={address}
          onSaved={async () => {
            await reload()
            router.replace(backHref)
            toast.success("Alamat tersimpan.")
          }}
          onGone={() => {
            toast.error("Alamat ini sudah tidak ada.")
            router.replace(ADDRESSES_HREF)
            void reload()
          }}
          onCancel={() => router.push(backHref)}
        />
      </div>
    </ResetOnLeave>
  )
}

function FormSkeleton() {
  return (
    <div className={CARD} aria-busy="true" aria-label="Memuat formulir">
      <div className="flex max-w-xl flex-col gap-5">
        {["h-11", "h-24", "h-72", "h-11"].map((height, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className={cn("w-full", height)} />
          </div>
        ))}
      </div>
    </div>
  )
}
