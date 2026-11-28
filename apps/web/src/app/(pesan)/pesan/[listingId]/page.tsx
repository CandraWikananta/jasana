import type { Metadata } from "next"
import { OrderFormPage } from "@/features/orders/components/order-form-page"

export const metadata: Metadata = { title: "Pesan jasa", robots: { index: false } }

export default async function PesanPage({ params }: PageProps<"/pesan/[listingId]">) {
  const { listingId } = await params
  return <OrderFormPage listingId={listingId} />
}
