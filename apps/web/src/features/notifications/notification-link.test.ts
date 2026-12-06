import { describe, expect, it } from "vitest"
import type { Area } from "@/features/auth/capabilities"
import type { NotificationRecipientRole, NotificationType } from "@/types/api/enums"
import { notificationArea, notificationHref } from "./notification-link"

const ORDER = "5749e86d-5dd2-4510-a46e-8282ac50af92"

const caps = (areas: Area[], extra: { isVerifiedProvider?: boolean; isWorker?: boolean } = {}) => ({
  areas,
  isVerifiedProvider: extra.isVerifiedProvider ?? areas.includes("usaha"),
  isWorker: extra.isWorker ?? areas.includes("pekerja"),
})
const ALL = caps(["pelanggan", "usaha", "pekerja", "admin"])

const note = (
  reference_type: string | null,
  recipient_role: NotificationRecipientRole | null,
  type: NotificationType = "ORDER_STATUS",
  reference_id: string | null = ORDER,
) => ({ type, reference_type, reference_id, recipient_role })

describe("notificationHref (usulan D371)", () => {
  it.each([
    ["CLIENT", `/pesanan/${ORDER}`],
    ["PROVIDER", `/usaha/pesanan/${ORDER}`],
    ["WORKER", `/pekerja/tugas/${ORDER}`],
    ["OFFERED_WORKER", "/pekerja"],
    ["ADMIN", "/admin/komplain"],
  ] as const)("order untuk %s", (role, href) => {
    expect(notificationHref(note("order", role), ALL)).toBe(href)
  })

  it("pesan baru membuka tab Pesan, kecuali tujuan tanpa tab itu", () => {
    expect(notificationHref(note("order", "CLIENT", "ORDER_MESSAGE"), ALL)).toBe(`/pesanan/${ORDER}?tab=pesan`)
    expect(notificationHref(note("order", "PROVIDER", "ORDER_MESSAGE"), ALL)).toBe(`/usaha/pesanan/${ORDER}?tab=pesan`)
    expect(notificationHref(note("order", "WORKER", "ORDER_MESSAGE"), ALL)).toBe(`/pekerja/tugas/${ORDER}?tab=pesan`)
    expect(notificationHref(note("order", "OFFERED_WORKER", "ORDER_MESSAGE"), ALL)).toBe("/pekerja")
  })

  it("ulasan dan komplain memakai peta order yang sama (usulan D370)", () => {
    expect(notificationHref(note("order", "PROVIDER", "REVIEW"), ALL)).toBe(`/usaha/pesanan/${ORDER}`)
    expect(notificationHref(note("order", "CLIENT", "REVIEW"), ALL)).toBe(`/pesanan/${ORDER}`)
    expect(notificationHref(note("order", "CLIENT", "DISPUTE"), ALL)).toBe(`/pesanan/${ORDER}`)
  })

  it("baris order lama tanpa peran: hanya akun yang semata pelanggan yang ditautkan (H237)", () => {
    expect(notificationHref(note("order", null), caps(["pelanggan"]))).toBe(`/pesanan/${ORDER}`)
    expect(notificationHref(note("order", null, "ORDER_MESSAGE"), caps(["pelanggan"]))).toBe(`/pesanan/${ORDER}?tab=pesan`)
    expect(notificationHref(note("order", null), caps(["pelanggan", "usaha"]))).toBeNull()
    expect(notificationHref(note("order", null), caps(["pelanggan", "pekerja"]))).toBeNull()
    expect(notificationHref(note("order", null), caps([]))).toBeNull()
  })

  it("profil usaha: terverifikasi ke profil, belum ke pendaftaran", () => {
    expect(notificationHref(note("provider_profile", "PROVIDER", "KYC"), caps(["pelanggan", "usaha"]))).toBe("/usaha/profil")
    expect(notificationHref(note("provider_profile", "PROVIDER", "KYC"), caps(["pelanggan", "usaha"], { isVerifiedProvider: false }))).toBe(
      "/usaha/daftar",
    )
    expect(notificationHref(note("provider_profile", null, "KYC"), caps(["pelanggan", "usaha"]))).toBe("/usaha/profil")
  })

  it("lamaran: pemilik ke Kelola pekerja, pelamar ke profil pekerja kalau sudah aktif", () => {
    const app = (role: NotificationRecipientRole | null) => note("provider_worker", role, "WORKER_APPLICATION")
    expect(notificationHref(app("PROVIDER"), caps(["pelanggan", "usaha"]))).toBe("/usaha/pekerja")
    expect(notificationHref(app("WORKER"), caps(["pelanggan", "pekerja"]))).toBe("/pekerja/profil")
    // Pelamar yang ditolak tidak punya area pekerja.
    expect(notificationHref(app("WORKER"), caps(["pelanggan"]))).toBeNull()
    // Baris lama: ditebak dari kapabilitas, pemilik lebih dulu.
    expect(notificationHref(app(null), caps(["pelanggan", "usaha", "pekerja"]))).toBe("/usaha/pekerja")
    expect(notificationHref(app(null), caps(["pelanggan", "pekerja"]))).toBe("/pekerja/profil")
    expect(notificationHref(app(null), caps(["pelanggan"]))).toBeNull()
  })

  it("usulan dan pencairan ke halamannya di area usaha", () => {
    expect(notificationHref(note("taxonomy_request", "PROVIDER", "TAXONOMY_REQUEST"), ALL)).toBe("/usaha/usulan")
    expect(notificationHref(note("withdrawal", null, "WITHDRAWAL"), ALL)).toBe("/usaha/saldo?tab=pencairan")
  })

  it("tanpa tautan: ulasan lama, jenis tak dikenal, dan tanpa referensi", () => {
    expect(notificationHref(note("review", null, "REVIEW"), ALL)).toBeNull()
    expect(notificationHref(note("verification_token", null, "ACCOUNT"), ALL)).toBeNull()
    expect(notificationHref(note(null, null, "SYSTEM", null), ALL)).toBeNull()
    expect(notificationHref(note("order", "CLIENT", "ORDER_STATUS", null), ALL)).toBeNull()
  })
})

describe("notificationArea (usulan D372)", () => {
  it("hanya untuk akun banyak area dan baris berperan", () => {
    expect(notificationArea({ recipient_role: "PROVIDER" }, ALL)).toBe("usaha")
    expect(notificationArea({ recipient_role: "OFFERED_WORKER" }, ALL)).toBe("pekerja")
    expect(notificationArea({ recipient_role: "ADMIN" }, ALL)).toBe("admin")
    expect(notificationArea({ recipient_role: "CLIENT" }, caps(["pelanggan"]))).toBeNull()
    expect(notificationArea({ recipient_role: null }, ALL)).toBeNull()
  })
})
