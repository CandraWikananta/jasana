import type { Metadata } from "next"
import { Suspense } from "react"
import { WalletPage } from "@/features/wallet/components/wallet-page"

export const metadata: Metadata = { title: "Saldo" }

export default function UsahaSaldoPage() {
  // Suspense: tab dan halaman tabel disimpan di query URL (useSearchParams).
  return (
    <Suspense fallback={null}>
      <WalletPage />
    </Suspense>
  )
}
