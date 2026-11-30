import { describe, expect, it } from "vitest"
import { ApiError } from "@/lib/api-client"
import { describeCheckInError, describeGeoError, describeVerifyError, LOCATION_HOWTO } from "./field-errors"

const outOfRadius = (distance = "340 m, radius 100 m") =>
  new ApiError(422, "CHECKIN_OUT_OF_RADIUS", [{ path: "distance_meters", message: distance }], null, "Lokasi Anda 340 m dari titik layanan, batasnya 100 m")

describe("describeCheckInError (usulan D324)", () => {
  it("jarak dan radius dari details server", () => {
    expect(describeCheckInError(outOfRadius(), 12)).toEqual({
      title: "Kamu masih di luar radius lokasi. Dekati alamat lalu coba lagi.",
      lines: ["Jarakmu sekitar 340 m dari titik layanan, batasnya 100 m."],
    })
  })

  it("petunjuk akurasi hanya kalau akurasi GPS lebih lebar dari radius server", () => {
    expect(describeCheckInError(outOfRadius(), 150.4).lines[1]).toBe("Sinyal GPS kurang akurat (±150 m). Coba di tempat terbuka.")
    expect(describeCheckInError(outOfRadius(), 100).lines).toHaveLength(1)
    expect(describeCheckInError(outOfRadius(), null).lines).toHaveLength(1)
  })

  it("details tidak terbaca: kalimat tetap benar tanpa angka", () => {
    expect(describeCheckInError(outOfRadius("jauh"), 500)).toEqual({ title: "Kamu masih di luar radius lokasi. Dekati alamat lalu coba lagi.", lines: [] })
  })

  it("galat lain memakai kalimat sudut pandang pekerja", () => {
    expect(describeCheckInError(new ApiError(0, null), 5).title).toBeTruthy()
    expect(describeCheckInError(new ApiError(0, null), 5).lines).toEqual([])
  })
})

describe("describeGeoError", () => {
  it("izin ditolak menjelaskan cara mengizinkan, termasuk Safari iPhone", () => {
    expect(describeGeoError({ code: 1 })).toEqual({ title: "Lokasimu belum terbaca. Izinkan akses lokasi lalu coba lagi.", lines: [LOCATION_HOWTO] })
    expect(describeGeoError({ code: 3 }).title).toMatch(/tempat terbuka/)
    expect(describeGeoError(new Error("geolocation")).title).toBe("Browser ini tidak bisa membaca lokasi.")
  })
})

describe("describeVerifyError (usulan D329)", () => {
  const invalid = (msg: string | null) => new ApiError(422, "VERIFICATION_CODE_INVALID", [], null, msg)
  it("sisa percobaan diurai dari pesan server (H194)", () => {
    expect(describeVerifyError(invalid("Kode salah, sisa 3 percobaan"))).toBe("Kode salah. Sisa 3 percobaan.")
    expect(describeVerifyError(invalid("Kode salah, sisa 0 percobaan"))).toBe("Kode salah. Kesempatan habis, tunggu sampai bisa dicoba lagi.")
    expect(describeVerifyError(invalid(null))).toBe("Kode salah.")
  })
  it("kedaluwarsa dan terkunci memakai peta kode", () => {
    expect(describeVerifyError(new ApiError(422, "VERIFICATION_CODE_EXPIRED"))).toBe("Kode sudah kedaluwarsa. Minta pelanggan membuat kode baru.")
    expect(describeVerifyError(new ApiError(429, "VERIFICATION_LOCKED"))).toMatch(/Terlalu banyak percobaan/)
  })
})
