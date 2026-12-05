import type { Metadata } from "next"
import { RegistrationPage } from "@/features/providers/components/registration-page"

export const metadata: Metadata = { title: "Daftar jadi penyedia" }

export default function DaftarUsahaPage() {
  return <RegistrationPage />
}
