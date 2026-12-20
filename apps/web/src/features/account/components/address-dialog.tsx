"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRef } from "react"
import { toast } from "sonner"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { qk } from "@/lib/query-keys"
import type { AddressDto } from "@/types/api/address"
import { AddressForm } from "./address-form"

/**
 * Tambah dan ubah alamat di modal (usulan D438, menggantikan halaman D429): Dialog 672 px di desktop (D403),
 * sheet dari bawah di bawah 640 px (DS 6.1). Dipakai /akun/alamat dan formulir pesan, jadi isian pesan tidak
 * perlu dititipkan dan dipulihkan lagi. Isi formulir dipasang ulang setiap dibuka (Radix melepas isinya saat
 * tertutup), jadi selalu mulai dari nilai alamat itu atau kosong.
 *
 * Klik di luar tidak menutup, supaya isian yang panjang (peta, wilayah) tidak hilang karena salah ketuk; tutup lewat
 * Batal, X, atau Escape. Fokus dikunci Radix dan kembali ke pemicunya, atau ke `returnFocus` kalau pemicunya hilang.
 */
export function AddressDialog({
  open,
  onOpenChange,
  address,
  onSaved,
  returnFocus,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** null untuk alamat baru. */
  address: AddressDto | null
  /** Setelah daftar alamat dimuat ulang dari server. */
  onSaved?: (saved: AddressDto) => void
  /** Tujuan fokus saat ditutup, misalnya dibuka dari menu yang sudah tertutup. */
  returnFocus?: () => HTMLElement | null
}) {
  const queryClient = useQueryClient()
  const saving = useRef(false)
  // "all": daftar alamat yang sedang tidak terpasang (halaman lain) juga harus sudah baru saat tampil lagi.
  const reload = () => queryClient.invalidateQueries({ queryKey: qk.addresses, refetchType: "all" })

  return (
    <Dialog open={open} onOpenChange={(next) => !saving.current && onOpenChange(next)}>
      <DialogContent
        className="sm:max-h-dialog sm:max-w-2xl"
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          const target = returnFocus?.()
          if (!target) return
          event.preventDefault()
          target.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{address ? "Ubah alamat" : "Tambah alamat"}</DialogTitle>
          <DialogDescription>
            {address ? "Perubahan tidak mengubah pesanan yang sudah dibuat." : "Simpan alamat rumah atau kantormu supaya tidak perlu diisi lagi saat memesan."}
          </DialogDescription>
        </DialogHeader>
        <AddressForm
          address={address}
          onSaved={async (saved) => {
            saving.current = true
            try {
              await reload()
            } finally {
              saving.current = false
            }
            onOpenChange(false)
            toast.success("Alamat tersimpan.")
            onSaved?.(saved)
          }}
          onGone={() => {
            toast.error("Alamat ini sudah tidak ada.")
            onOpenChange(false)
            void reload()
          }}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
