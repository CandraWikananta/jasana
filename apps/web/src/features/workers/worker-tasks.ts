import type { OrderStatus } from "@jasana/shared"
import type { OrderDetail } from "@/types/api/order"

// Tab /pekerja/tugas (PRD Frontend 4.2, usulan D319). GET /orders?as=worker menggabungkan baris
// penanggung jawab, pendamping, dan tawaran tanpa filter peran, jadi pembagian peran dan mode dilakukan
// di sini. Status non-terminal diambil satu halaman (seorang pekerja hanya punya sedikit), sedangkan
// Selesai berhalaman di server karena terus bertambah.

/** Status setelah diterima yang masih menuntut pekerja hadir. DISPUTED sengaja di Selesai (tanpa aksi pekerja). */
export const OPEN_TASK_STATUSES: OrderStatus[] = ["ACCEPTED", "PAID", "ON_THE_WAY", "ARRIVED", "IN_PROGRESS", "AWAITING_VERIFICATION"]
export const DONE_TASK_STATUSES: OrderStatus[] = ["COMPLETED", "DISPUTED", "SETTLED", "CANCELLED", "REFUNDED", "PAYMENT_EXPIRED"]
/** Batas `limit` GET /orders (lib/pagination.ts di apps/api). */
export const OPEN_TASK_LIMIT = 100

const UNDERWAY = new Set<OrderStatus>(["ON_THE_WAY", "ARRIVED", "IN_PROGRESS", "AWAITING_VERIFICATION"])

/**
 * Label tab dibuat pendek supaya empat tab muat satu baris di HP; arti lengkapnya di judul panel
 * (`title`), misalnya "Tugas sebagai pendamping" (PRD Frontend 4.2).
 */
export const WORKER_TASK_TABS = [
  { value: "aktif", label: "Aktif", title: "Tugas aktif", empty: "Tidak ada tugas aktif", description: "Pesanan Sekarang yang kamu ambil dan pekerjaan yang sedang berjalan muncul di sini." },
  { value: "terjadwal", label: "Terjadwal", title: "Tugas terjadwal", empty: "Belum ada tugas terjadwal", description: "Pesanan terjadwal yang ditugaskan pemilik usaha kepadamu muncul di sini." },
  { value: "pendamping", label: "Pendamping", title: "Tugas sebagai pendamping", empty: "Belum ada tugas sebagai pendamping", description: "Pesanan tempat kamu ikut membantu penanggung jawab muncul di sini." },
  { value: "selesai", label: "Selesai", title: "Tugas selesai", empty: "Belum ada tugas selesai", description: "Tugas yang sudah selesai, dalam komplain, atau dibatalkan muncul di sini." },
] as const

export type WorkerTaskTab = (typeof WORKER_TASK_TABS)[number]["value"]

export function parseWorkerTaskTab(value: string | null): WorkerTaskTab {
  return WORKER_TASK_TABS.some((t) => t.value === value) ? (value as WorkerTaskTab) : "aktif"
}

export const isAssigneeOf = (order: OrderDetail, workerId: string) => order.assigned_worker?.id === workerId
export const isCrewOf = (order: OrderDetail, workerId: string) => !isAssigneeOf(order, workerId) && order.crew.some((c) => c.id === workerId)

const scheduledTime = (o: OrderDetail) => (o.scheduled_at ? new Date(o.scheduled_at).getTime() : Number.POSITIVE_INFINITY)

/**
 * Aktif: penanggung jawab yang sedang di lapangan, ditambah pesanan Sekarang yang sudah diambil (harus
 * segera berangkat). Terjadwal: penanggung jawab pesanan Terjadwal yang belum berangkat, jadwal terdekat
 * dulu. Pendamping: ikut di pesanan orang lain. Baris tawaran (PENDING_ACCEPTANCE) tidak masuk.
 */
export function splitWorkerTasks(orders: OrderDetail[], workerId: string) {
  const open = orders.filter((o) => OPEN_TASK_STATUSES.includes(o.status))
  const mine = open.filter((o) => isAssigneeOf(o, workerId))
  return {
    aktif: mine.filter((o) => UNDERWAY.has(o.status) || o.booking_mode === "AVAILABLE_NOW"),
    terjadwal: mine
      .filter((o) => !UNDERWAY.has(o.status) && o.booking_mode === "SCHEDULED")
      .sort((a, b) => scheduledTime(a) - scheduledTime(b)),
    pendamping: open.filter((o) => isCrewOf(o, workerId)).sort((a, b) => scheduledTime(a) - scheduledTime(b)),
  }
}
