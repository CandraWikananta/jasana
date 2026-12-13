import type { LucideIcon } from "lucide-react"
import { ACTION_ICON } from "@/lib/action-icons"
import type { OrderActionId } from "./order-actions"

// Usulan D402: ikon tombol aksi pesanan per id, terpisah dari getOrderActions() supaya fungsi itu tetap
// murni (D214). Record memaksa setiap id baru punya ikon. Dipakai bar aksi, sheet "Lainnya", kartu
// tawaran, dan tombol konfirmasinya.
export const ORDER_ACTION_ICON: Record<OrderActionId, LucideIcon> = {
  cancel: ACTION_ICON.batalkanPesanan,
  accept: ACTION_ICON.setujui,
  reject: ACTION_ICON.tolak,
  claim: ACTION_ICON.setujui,
  skip_offer: ACTION_ICON.lewati,
  pay: ACTION_ICON.bayar,
  reassign: ACTION_ICON.gantiPenanggungJawab,
  edit_crew: ACTION_ICON.aturPendamping,
  depart: ACTION_ICON.berangkat,
  check_in: ACTION_ICON.sampai,
  start: ACTION_ICON.mulai,
  finish: ACTION_ICON.tandaiSelesai,
  verify: ACTION_ICON.verifikasiKode,
  request_new_code: ACTION_ICON.mintaKode,
  open_dispute: ACTION_ICON.komplain,
  add_evidence: ACTION_ICON.tambah,
  review: ACTION_ICON.ulasan,
}
