import { notFound } from "next/navigation"

// H136: seluruh menu usaha sudah punya halaman sendiri, jadi penampung sementara dihapus. Rute tangkap-semua
// tetap ada supaya alamat yang salah di /usaha/* memakai not-found.tsx area ini (sidebar tetap tampil),
// bukan 404 halaman akar.
export default function UsahaUnknownPage(): never {
  notFound()
}
