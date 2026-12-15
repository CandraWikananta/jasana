import type { Metadata } from "next"
import { EditAddressPage } from "@/features/account/components/address-form-page"

export const metadata: Metadata = { title: "Ubah alamat" }

export default async function UbahAlamatPage({ params }: PageProps<"/akun/alamat/[id]/ubah">) {
  const { id } = await params
  return <EditAddressPage id={id} />
}
