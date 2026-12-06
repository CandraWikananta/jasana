import type { Metadata } from "next"
import dynamic from "next/dynamic"
import { Skeleton } from "@/components/ui/skeleton"

export const metadata: Metadata = { title: "Kelola jasa" }

// Editor jasa dimuat terpisah (PRD Frontend 9.1): formulirnya paling berat di area usaha.
const ListingEditorPage = dynamic(() => import("@/features/listings/editor/listing-editor-page").then((m) => m.ListingEditorPage), {
  loading: () => <Skeleton className="h-96 w-full rounded-lg" />,
})

export default async function UsahaJasaEditorPage({ params }: PageProps<"/usaha/jasa/[id]">) {
  const { id } = await params
  return <ListingEditorPage id={id} />
}
