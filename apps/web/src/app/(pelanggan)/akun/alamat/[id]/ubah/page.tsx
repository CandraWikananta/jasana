import { redirect } from "next/navigation"

/** Usulan D438 (R5): ubah alamat pindah ke modal di /akun/alamat. Rute lama hanya pengalih untuk tautan lama. */
export default function UbahAlamatPage() {
  redirect("/akun/alamat")
}
