import type { OrderStatus } from "@jasana/shared"
import { getCapabilities } from "@/features/auth/capabilities"
import { formatJam } from "@/lib/time"
import type { Me } from "@/types/api/auth"
import type { OrderDetail, VerificationCodeDto } from "@/types/api/order"
import { EVIDENCE_MAX_PER_PARTY } from "./evidence"

// Satu pintu tombol aksi order (D214, Matriks-UI-Order Bagian 7), padanan transitionOrder() di
// backend. Murni: tanpa fetch, tanpa hook, tanpa Date.now(). Server tetap penentu; fungsi ini
// hanya menentukan tombol yang DITAWARKAN. Batas waktu dibaca dari kolom OrderDto (H131).

export type OrderActionId =
  | "cancel" | "accept" | "reject" | "claim" | "skip_offer"
  | "pay" | "reassign" | "edit_crew"
  | "depart" | "check_in" | "start" | "finish" | "verify"
  | "request_new_code" | "open_dispute" | "add_evidence" | "review"

export interface Viewer {
  isClient: boolean
  isOwner: boolean
  isAssignee: boolean
  isCrew: boolean
  isOfferRecipient: boolean
  isAdmin: boolean
  providerType: "INDIVIDUAL" | "BUSINESS" | null
}

export interface OrderAction {
  id: OrderActionId
  label: string
  /** Label selama diproses, berakhiran "…" (DS 6.1). */
  pendingLabel: string
  variant: "primary" | "secondary" | "destructive" | "now"
  enabled: boolean
  disabledReason?: string
  needsConfirm: boolean
  /** Isi dialog konfirmasi. Ada di sini supaya dialog tidak perlu bercabang status (Matriks 3.4). */
  confirmText?: string
}

/**
 * Data di luar OrderDto. `verification` dari GET atau POST /orders/:id/verification-code (hanya
 * client) lebih segar daripada kolom order di cache, jadi dipakai kalau ada.
 */
export interface OrderActionContext {
  verification?: VerificationCodeDto | null
  /** Kembali dari halaman invoice (usulan D287): Bayar tetap bisa, tapi tidak lagi diajak membayar ulang. */
  paymentReturned?: boolean
  /** Sisa jatah bukti penampil dari GET /disputes/:id (usulan D301). Tidak ada = belum dimuat, tombol tetap aktif. */
  evidenceLeft?: number
}

const LABEL: Record<OrderActionId, [label: string, pending: string]> = {
  cancel: ["Batalkan pesanan", "Membatalkan…"],
  accept: ["Terima", "Menerima…"],
  reject: ["Tolak", "Menolak…"],
  claim: ["Ambil", "Mengambil…"],
  skip_offer: ["Lewati", "Melewati…"],
  pay: ["Bayar sekarang", "Membuka pembayaran…"],
  reassign: ["Ganti penanggung jawab", "Mengganti…"],
  edit_crew: ["Atur pendamping", "Menyimpan…"],
  depart: ["Berangkat", "Memproses…"],
  check_in: ["Saya sudah sampai", "Mengecek lokasi…"],
  start: ["Mulai kerjakan", "Memproses…"],
  finish: ["Tandai selesai", "Memproses…"],
  verify: ["Verifikasi", "Memeriksa…"],
  request_new_code: ["Minta kode baru", "Meminta…"],
  open_dispute: ["Ajukan komplain", "Mengajukan…"],
  add_evidence: ["Tambah bukti", "Mengunggah…"],
  review: ["Beri ulasan", "Mengirim…"],
}

// Urutan tampil. Aksi pelaksanaan di depan, sehingga saat dua kapabilitas sama-sama punya aksi
// utama, aksi pelaksanaan yang tetap menonjol (Matriks 7). Batalkan dan Tolak selalu paling akhir.
const ORDER: OrderActionId[] = [
  "claim", "depart", "check_in", "start", "finish", "verify",
  "accept", "pay", "request_new_code", "review",
  "reassign", "edit_crew", "skip_offer", "open_dispute", "add_evidence",
  "reject", "cancel",
]

const DISPUTABLE = new Set<OrderStatus>(["ARRIVED", "IN_PROGRESS", "AWAITING_VERIFICATION", "COMPLETED"])

const CANCEL_BY: Partial<Record<OrderStatus, (v: Viewer) => boolean>> = {
  PENDING_ACCEPTANCE: (v) => v.isClient,
  ACCEPTED: (v) => v.isClient || v.isOwner,
  PAID: (v) => v.isClient || v.isOwner || v.isAdmin,
  ON_THE_WAY: (v) => v.isClient || v.isOwner || v.isAdmin,
}

export function getViewer(order: OrderDetail, me: Me, opts: { offered?: boolean } = {}): Viewer {
  const caps = getCapabilities(me)
  const isOwner = caps.isVerifiedProvider && me.provider?.id === order.provider.id
  const workerId = me.worker?.id
  // OrderDto tidak memuat daftar penerima tawaran. Server hanya memperlihatkan order
  // PENDING_ACCEPTANCE Available Now ke pekerja bukan pemilik kalau dia penerima yang belum
  // menolak, jadi bagi mereka "bisa melihat" berarti "ditawari". Pemilik melihat seluruh order
  // usahanya, jadi butuh petunjuk `offered` dari daftar `?as=worker` atau event `order:offer`.
  const offerOpen =
    order.status === "PENDING_ACCEPTANCE" &&
    order.booking_mode === "AVAILABLE_NOW" &&
    me.worker?.provider_profile_id === order.provider.id
  return {
    isClient: order.client_id === me.id,
    isOwner,
    isAssignee: workerId !== undefined && order.assigned_worker?.id === workerId,
    isCrew: workerId !== undefined && order.crew.some((c) => c.id === workerId),
    isOfferRecipient: offerOpen && (isOwner ? opts.offered === true : true),
    isAdmin: caps.isAdmin,
    providerType: caps.providerType,
  }
}

const passed = (iso: string | null, now: Date) => iso !== null && now.getTime() >= new Date(iso).getTime()
const before = (iso: string | null, now: Date) => iso === null || now.getTime() <= new Date(iso).getTime()

export function getOrderActions(
  order: OrderDetail,
  viewer: Viewer,
  now: Date,
  ctx: OrderActionContext = {},
): OrderAction[] {
  const out = new Map<OrderActionId, OrderAction>()
  const add = (id: OrderActionId, variant: OrderAction["variant"], extra: Partial<OrderAction> = {}) => {
    const [label, pendingLabel] = LABEL[id]
    if (!out.has(id)) out.set(id, { id, label, pendingLabel, variant, enabled: true, needsConfirm: false, ...extra })
  }
  const disabledIf = (cond: boolean, reason: string): Partial<OrderAction> =>
    cond ? { enabled: false, disabledReason: reason } : {}

  const { status } = order
  const business = viewer.providerType === "BUSINESS"
  const responseOver = disabledIf(passed(order.response_deadline_at, now), "Waktu respons habis")
  // Kunci percobaan kode berlaku untuk Verifikasi (pekerja) dan Minta kode baru (client).
  const lockedUntil = ctx.verification ? ctx.verification.locked_until : order.verification_locked_until
  const locked = lockedUntil !== null && !passed(lockedUntil, now)

  switch (status) {
    case "PENDING_ACCEPTANCE":
      if (viewer.isOfferRecipient) {
        add("claim", "now", responseOver)
        // Pemilik menolak lewat Tolak (T2). Lewati hanya untuk penerima yang bukan pemilik (Matriks 1).
        if (!viewer.isOwner) add("skip_offer", "secondary", responseOver)
      }
      if (viewer.isOwner) {
        add("accept", "primary", responseOver)
        add("reject", "destructive", { needsConfirm: true, confirmText: "Pesanan ini akan ditolak dan pelanggan diberi tahu." })
      }
      break
    case "ACCEPTED":
      if (viewer.isClient) {
        // POST /payment mengembalikan invoice yang sama, jadi membuka lagi tidak menagih dua kali (D286).
        const reopen: Partial<OrderAction> = ctx.paymentReturned ? { label: "Lanjut bayar" } : {}
        add("pay", ctx.paymentReturned ? "secondary" : "primary", {
          ...reopen,
          ...disabledIf(passed(order.payment_deadline_at, now), "Batas pembayaran habis"),
        })
      }
      break
    case "PAID":
      if (viewer.isAssignee) {
        // Null untuk Sekarang: langsung boleh berangkat. Jeda Terjadwal dihitung server (H131).
        const start = order.depart_available_at
        add("depart", "primary", start !== null && !passed(start, now)
          ? { enabled: false, disabledReason: `Bisa berangkat mulai pukul ${formatJam(start)}` }
          : {})
      }
      break
    case "ON_THE_WAY":
      if (viewer.isAssignee) add("check_in", "primary")
      break
    case "ARRIVED":
      if (viewer.isAssignee) add("start", "primary")
      break
    case "IN_PROGRESS":
      if (viewer.isAssignee) {
        add("finish", "primary", {
          needsConfirm: true,
          confirmText: "Pastikan pekerjaan sudah selesai. Pelanggan akan diminta memberikan kode verifikasi.",
        })
      }
      break
    case "AWAITING_VERIFICATION": {
      if (viewer.isAssignee) {
        add("verify", "primary", locked ? { enabled: false, disabledReason: `Bisa dicoba lagi mulai pukul ${formatJam(lockedUntil!)}` } : {})
      }
      const expiresAt = ctx.verification ? ctx.verification.expires_at : order.verification_expires_at
      if (viewer.isClient && passed(expiresAt, now)) {
        add("request_new_code", "primary", locked
          ? { enabled: false, disabledReason: `Bisa diminta lagi mulai pukul ${formatJam(lockedUntil!)}` }
          : {})
      }
      break
    }
    case "COMPLETED":
    case "SETTLED":
      if (viewer.isClient && order.completed_at && !order.has_review && before(order.review_deadline_at, now)) {
        add("review", "primary")
      }
      break
    case "DISPUTED":
      // DISPUTED selalu berarti komplain ada (T13 sampai T19), jadi tidak perlu memeriksa `dispute`.
      if (viewer.isClient || viewer.isOwner) {
        add("add_evidence", "secondary", disabledIf(ctx.evidenceLeft === 0, `Batas ${EVIDENCE_MAX_PER_PARTY} bukti sudah tercapai`))
      }
      break
  }

  // Pengelolaan oleh pemilik BUSINESS sebelum berangkat (Matriks 4).
  if (viewer.isOwner && business && (status === "ACCEPTED" || status === "PAID")) {
    add("reassign", "secondary")
    if (order.booking_mode === "SCHEDULED") add("edit_crew", "secondary")
  }

  // Komplain (Matriks 3.3).
  if (DISPUTABLE.has(status) && !order.dispute && before(order.settlement_due_at, now) && (viewer.isClient || viewer.isOwner)) {
    add("open_dispute", "secondary")
  }

  // Batalkan (Matriks 3.4). Pekerja yang bukan pemilik tidak pernah melihatnya.
  if (CANCEL_BY[status]?.(viewer)) {
    const paid = status === "PAID" || status === "ON_THE_WAY"
    // D299 (usulan D327): jadwal lewat tapi pekerja belum berangkat, Batalkan jadi aksi utama client.
    const noShow = viewer.isClient && status === "PAID" && order.booking_mode === "SCHEDULED" && passed(order.scheduled_at, now)
    add("cancel", noShow ? "primary" : "destructive", {
      needsConfirm: true,
      confirmText: !paid
        ? "Pesanan dibatalkan."
        : viewer.isClient
          ? "Pesanan dibatalkan dan dananya dikembalikan kepadamu."
          : "Pesanan dibatalkan dan dana dikembalikan ke pelanggan.",
    })
  }

  // Paling banyak satu aksi menonjol (primary atau now). Yang pertama menurut ORDER menang.
  let emphasized = false
  return [...out.values()]
    .sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id))
    .map((action) => {
      if (action.variant !== "primary" && action.variant !== "now") return action
      if (emphasized) return { ...action, variant: "secondary" as const }
      emphasized = true
      return action
    })
}

/**
 * Aksi yang punya handler di /pesanan/[id] (ClientOrderDetail). Handler di sana bertipe Record atas
 * daftar ini, jadi yang terlewat gagal di typecheck; test memastikan getOrderActions untuk penampil
 * client tidak pernah menawarkan aksi di luar daftar (usulan D300).
 */
export const CLIENT_ACTION_IDS = ["cancel", "pay", "request_new_code", "review", "open_dispute", "add_evidence"] as const satisfies readonly OrderActionId[]
export type ClientActionId = (typeof CLIENT_ACTION_IDS)[number]

/**
 * Aksi yang punya handler di /usaha/pesanan/[id] dan dashboard usaha. Aksi pelaksanaan pemilik yang juga
 * penanggung jawab tidak di sini: dikerjakan dari area pekerja (usulan D328, H189), lewat getOwnerViewer.
 */
export const OWNER_ACTION_IDS = [
  "accept", "reject", "claim", "reassign", "edit_crew", "cancel", "open_dispute", "add_evidence",
] as const satisfies readonly OrderActionId[]
export type OwnerActionId = (typeof OWNER_ACTION_IDS)[number]

/** Aksi tawaran (Matriks 2.1): kartu tawaran dan /pekerja/tugas/[id]. */
export const OFFER_ACTION_IDS = ["claim", "skip_offer"] as const satisfies readonly OrderActionId[]
export type OfferActionId = (typeof OFFER_ACTION_IDS)[number]

/** Aksi lapangan penanggung jawab (Matriks 2.3 sampai 2.7), hanya di /pekerja/tugas/[id]. */
export const FIELD_ACTION_IDS = ["depart", "check_in", "start", "finish", "verify"] as const satisfies readonly OrderActionId[]
export type FieldActionId = (typeof FIELD_ACTION_IDS)[number]

/** Seluruh aksi yang punya handler di area pekerja (H192). */
export const WORKER_ACTION_IDS = [...OFFER_ACTION_IDS, ...FIELD_ACTION_IDS] as const satisfies readonly OrderActionId[]
export type WorkerActionId = (typeof WORKER_ACTION_IDS)[number]

/**
 * Penampil di area pekerja (usulan D321): sudut pandang pekerja saja. Pemilik yang juga pekerja tampil
 * sebagai pekerja biasa di sini; Terima, Tolak, penugasan, dan banner pemilik tetap di /usaha. Baris yang
 * sampai ke area ini datang dari GET /orders?as=worker atau GET /orders/:id yang hanya memberi akses ke
 * penerima tawaran yang belum melewati, jadi `offered` selalu benar untuk PENDING_ACCEPTANCE di sini.
 */
export function getWorkerViewer(order: OrderDetail, me: Me): Viewer {
  return { ...getViewer(order, me, { offered: true }), isOwner: false, isClient: false }
}

/**
 * Penampil di area usaha (usulan D328, H189): pemilik yang juga penanggung jawab tidak mendapat aksi
 * lapangan di sini. GPS, kirim posisi, dan input kode cukup hidup di /pekerja/tugas/[id] (D321).
 */
export function getOwnerViewer(order: OrderDetail, me: Me, opts: { offered?: boolean } = {}): Viewer {
  return { ...getViewer(order, me, opts), isAssignee: false }
}

/**
 * Usulan D306 (menutup H169): di bawah lg bar paling banyak dua slot. Kalau aksinya lebih dari dua, yang
 * tampil aksi pertama menurut ORDER ditambah "Lainnya"; sisanya ke sheet, yang berbahaya paling bawah.
 */
export function splitBarActions(actions: OrderAction[]): { inline: OrderAction[]; more: OrderAction[]; moreDanger: OrderAction[] } {
  if (actions.length <= 2) return { inline: actions, more: [], moreDanger: [] }
  const [first, ...rest] = actions
  return {
    inline: [first!],
    more: rest.filter((a) => a.variant !== "destructive"),
    moreDanger: rest.filter((a) => a.variant === "destructive"),
  }
}
