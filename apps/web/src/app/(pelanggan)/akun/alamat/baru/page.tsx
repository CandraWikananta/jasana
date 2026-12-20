import { redirect } from "next/navigation"

/**
 * Usulan D438 (R5): tambah alamat pindah ke modal di /akun/alamat, menggantikan halaman D429. Rute lama tetap
 * ada sebagai pengalih untuk tautan dan markah lama; `next` dari formulir pesan tidak dipakai lagi.
 */
export default function TambahAlamatPage() {
  redirect("/akun/alamat")
}
