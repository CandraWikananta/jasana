import type { Metadata } from "next"
import { Suspense } from "react"
import { NewAddressPage } from "@/features/account/components/address-form-page"

export const metadata: Metadata = { title: "Tambah alamat" }

export default function TambahAlamatPage() {
  return (
    <Suspense fallback={null}>
      <NewAddressPage />
    </Suspense>
  )
}
