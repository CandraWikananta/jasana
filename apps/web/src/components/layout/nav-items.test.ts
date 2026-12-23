import { describe, expect, it } from "vitest"
import { assistantWidgetAt, bottomNavAt, findNavItem, navSlugs, NAV } from "./nav-items"

describe("bottomNavAt", () => {
  it("pekerja di bawah lg, termasuk halaman anaknya (usulan D441)", () => {
    expect(bottomNavAt("/pekerja")).toBe("belowLg")
    expect(bottomNavAt("/pekerja/tugas/abc")).toBe("belowLg")
  })

  it("pelanggan hanya di HP: area pelanggan, Beranda, dan Cari", () => {
    for (const path of ["/", "/cari", "/pesanan", "/pesanan/abc", "/notifikasi", "/akun/alamat", "/pesan/abc"]) {
      expect(bottomNavAt(path), path).toBe("mobile")
    }
  })

  it("tidak ada di detail jasa, profil penyedia, usaha, admin, dan /pekerjaan", () => {
    for (const path of ["/listing/abc", "/penyedia/abc", "/usaha", "/admin/penyedia", "/pekerjaan", "/masuk"]) {
      expect(bottomNavAt(path), path).toBeNull()
    }
  })
})

describe("assistantWidgetAt", () => {
  it("publik dan pelanggan", () => {
    for (const path of ["/", "/cari", "/penyedia/abc", "/akun", "/akun/alamat", "/notifikasi", "/pesanan"]) {
      expect(assistantWidgetAt(path), path).toBe("all")
    }
  })

  it("detail jasa mulai lg, karena bar Pesan", () => {
    expect(assistantWidgetAt("/listing/abc")).toBe("lg")
  })

  it("detail pesanan mulai lg, karena bar aksi pesanan (usulan D282)", () => {
    expect(assistantWidgetAt("/pesanan/abc")).toBe("lg")
  })

  it("tidak di /asisten dan form pesan", () => {
    expect(assistantWidgetAt("/asisten")).toBeNull()
    expect(assistantWidgetAt("/pesan/abc")).toBeNull()
  })
})

describe("halaman penampung", () => {
  it("menemukan item menu dari slug dan menolak slug lain", () => {
    expect(findNavItem("admin", ["penyedia"])?.label).toBe("Penyedia")
    expect(findNavItem("usaha", ["saldo"])?.label).toBe("Saldo")
    expect(findNavItem("usaha", ["apa"])).toBeUndefined()
    expect(findNavItem("usaha", ["saldo", "lain"])).toBeUndefined()
  })

  it("slug statis tanpa akar area", () => {
    expect(navSlugs("pekerja")).toEqual([{ slug: ["tugas"] }, { slug: ["profil"] }])
  })
})

describe("W9a (usulan D372, D375)", () => {
  it("item Notifikasi pelanggan membawa lencana; Pengembalian dana tepat setelah Pencairan", () => {
    expect(NAV.pelanggan.find((i) => i.href === "/notifikasi")?.badge).toBe("notifications")
    const admin = NAV.admin.map((i) => i.href)
    expect(admin.indexOf("/admin/pengembalian-dana")).toBe(admin.indexOf("/admin/pencairan") + 1)
  })
})
