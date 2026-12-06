import type { Metadata } from "next"
import dynamic from "next/dynamic"
import { Skeleton } from "@/components/ui/skeleton"

export const metadata: Metadata = { title: "Jasa baru" }

// Editor jasa dimuat terpisah (PRD Frontend 9.1).
const ListingCreatePage = dynamic(() => import("@/features/listings/editor/listing-editor-page").then((m) => m.ListingCreatePage), {
  loading: () => <Skeleton className="h-96 w-full max-w-2xl rounded-lg" />,
})

export default function UsahaJasaBaruPage() {
  return <ListingCreatePage />
}
