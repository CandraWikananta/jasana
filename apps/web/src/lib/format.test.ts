import { describe, expect, it } from "vitest"
import { formatDelta, formatDurasi, formatJarak, formatMeter, formatPersen, formatNilaiAtribut, formatRating, formatRupiah, formatRupiahRingkas, formatSisa, formatUkuranBerkas } from "./format"

describe("formatRupiah", () => {
  it("memformat integer rupiah tanpa spasi", () => {
    expect(formatRupiah(150000)).toBe("Rp150.000")
    expect(formatRupiah(1250000)).toBe("Rp1.250.000")
  })
  it("nol dan negatif", () => {
    expect(formatRupiah(0)).toBe("Rp0")
    expect(formatRupiah(-50000)).toBe("-Rp50.000")
  })
})

describe("formatDelta", () => {
  it("positif, nol, negatif", () => {
    expect(formatDelta(25000)).toBe("+Rp25.000")
    expect(formatDelta(0)).toBe("Termasuk")
    expect(formatDelta(-10000)).toBe("-Rp10.000")
  })
})

describe("formatJarak", () => {
  it("meter di bawah 1 km, km dengan koma di atasnya", () => {
    expect(formatJarak(0)).toBe("0 m")
    expect(formatJarak(350.4)).toBe("350 m")
    expect(formatJarak(1200)).toBe("1,2 km")
    expect(formatJarak(12345)).toBe("12,3 km")
  })
  it("999,6 m dibulatkan jadi 1,0 km, bukan 1000 m", () => {
    expect(formatJarak(999.6)).toBe("1,0 km")
  })
})

describe("formatRating", () => {
  it("satu desimal dengan koma", () => {
    expect(formatRating(4.8)).toBe("4,8")
    expect(formatRating(5)).toBe("5,0")
    expect(formatRating(4.25)).toBe("4,3")
  })
})

describe("formatDurasi", () => {
  it("menit, jam bulat, jam dan menit", () => {
    expect(formatDurasi(0)).toBe("0 menit")
    expect(formatDurasi(45)).toBe("45 menit")
    expect(formatDurasi(120)).toBe("2 jam")
    expect(formatDurasi(90)).toBe("1 jam 30 menit")
  })
})

describe("formatNilaiAtribut", () => {
  it("daftar, boolean, angka bersatuan, kosong", () => {
    expect(formatNilaiAtribut(["Sport", "Matic"], null)).toBe("Sport, Matic")
    expect(formatNilaiAtribut(true, null)).toBe("Ya")
    expect(formatNilaiAtribut(false, null)).toBe("Tidak")
    expect(formatNilaiAtribut(2, "PK")).toBe("2 PK")
    expect(formatNilaiAtribut("Keduanya bisa", null)).toBe("Keduanya bisa")
    expect(formatNilaiAtribut([], null)).toBeNull()
    expect(formatNilaiAtribut("", null)).toBeNull()
    expect(formatNilaiAtribut(undefined, null)).toBeNull()
  })
})

describe("formatSisa", () => {
  it("jam dan menit di atas satu jam, mm:ss di bawahnya", () => {
    expect(formatSisa(83_700)).toBe("23 jam 15 menit")
    expect(formatSisa(7200)).toBe("2 jam")
    expect(formatSisa(3599)).toBe("59:59")
    expect(formatSisa(299)).toBe("04:59")
    expect(formatSisa(0)).toBe("00:00")
    expect(formatSisa(-5)).toBe("00:00")
  })
})

describe("formatUkuranBerkas", () => {
  it("KB di bawah 1 MB, MB satu desimal", () => {
    expect(formatUkuranBerkas(10)).toBe("1 KB")
    expect(formatUkuranBerkas(240 * 1024)).toBe("240 KB")
    expect(formatUkuranBerkas(1.25 * 1024 * 1024)).toBe("1,3 MB")
  })
})

describe("formatPersen dan formatMeter (laporan admin)", () => {
  it("dua desimal paling banyak, koma desimal", () => {
    expect(formatPersen(12.5)).toBe("12,5%")
    expect(formatPersen(33.33)).toBe("33,33%")
    expect(formatPersen(100)).toBe("100%")
    expect(formatMeter(1234.56)).toBe("1.234,56 m")
  })
})

describe("formatRupiahRingkas (sumbu grafik laporan)", () => {
  it("memakai satuan rb, jt, dan M dengan satu desimal paling banyak", () => {
    expect(formatRupiahRingkas(0)).toBe("Rp0")
    expect(formatRupiahRingkas(500)).toBe("Rp500")
    expect(formatRupiahRingkas(850_000)).toBe("Rp850 rb")
    expect(formatRupiahRingkas(1_250_000)).toBe("Rp1,3 jt")
    expect(formatRupiahRingkas(3_000_000_000)).toBe("Rp3 M")
    expect(formatRupiahRingkas(-75_000)).toBe("-Rp75 rb")
  })
  it("naik ke satuan berikutnya saat pembulatan mencapai 1.000", () => {
    expect(formatRupiahRingkas(999_950)).toBe("Rp1 jt")
  })
})
