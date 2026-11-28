import type { Metadata } from "next"
import { OrderPlaceholder } from "@/features/orders/components/order-placeholder"

export const metadata: Metadata = { title: "Detail pesanan" }

export default async function PesananDetailPage({ params }: PageProps<"/pesanan/[id]">) {
  const { id } = await params
  return <OrderPlaceholder id={id} />
}
