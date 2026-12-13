import { describe, expect, it } from "vitest"
import { ApiError } from "@/lib/api-client"
import { CHECK_IN_TOAST, checkInFeedback, describeCheckInError, describeGeoError, describeVerifyError, LOCATION_HOWTO } from "./field-errors"

/** Bentuk 422 sejak usulan D385: teks lama tetap ada, angkanya di `value`. */
const outOfRadius = (distance: number | null = 340, radius = 100) =>
  new ApiError(
    422,
    "CHECKIN_OUT_OF_RADIUS",
    [
      { path: "distance_meters", message: `${distance} m, radius ${radius} m`, ...(distance === null ? {} : { value: distance }) },
      { path: "radius_meters", message: `${radius} m`, value: radius },
    ],
    null,
    "Lokasimu 340 m dari titik layanan, batasnya 100 m",
  )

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

  it("value tidak ada: kalimat tetap benar tanpa angka, teks pesan tidak diurai lagi", () => {
    expect(describeCheckInError(outOfRadius(null), 500)).toEqual({ title: "Kamu masih di luar radius lokasi. Dekati alamat lalu coba lagi.", lines: [] })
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

describe("checkInFeedback (usulan D407)", () => {
  it("di luar radius menjadi toast berisi jarak, batas, dan saran GPS", () => {
    expect(checkInFeedback(outOfRadius(), 150)).toEqual({
      via: "toast",
      notice: {
        title: "Kamu masih di luar radius lokasi. Dekati alamat lalu coba lagi.",
        lines: ["Jarakmu sekitar 340 m dari titik layanan, batasnya 100 m.", "Sinyal GPS kurang akurat (±150 m). Coba di tempat terbuka."],
      },
    })
  })
  it("GPS tidak tersedia atau habis waktu menjadi toast", () => {
    expect(checkInFeedback({ code: 2 }, null).via).toBe("toast")
    expect(checkInFeedback({ code: 3 }, null).via).toBe("toast")
  })
  it("izin ditolak dan browser tanpa geolokasi tetap banner", () => {
    expect(checkInFeedback({ code: 1 }, null)).toEqual({ via: "banner", notice: describeGeoError({ code: 1 }) })
    expect(checkInFeedback(new Error("geolocation"), null).via).toBe("banner")
  })
  it("galat server lain menjadi toast", () => {
    expect(checkInFeedback(new ApiError(0, null), 5).via).toBe("toast")
  })
  it("toast 8 detik dengan id tetap", () => {
    expect(CHECK_IN_TOAST).toEqual({ id: "check-in", duration: 8000 })
  })
})

describe("describeVerifyError (usulan D329)", () => {
  const invalid = (left: number | null) =>
    new ApiError(
      422,
      "VERIFICATION_CODE_INVALID",
      left === null ? [] : [{ path: "attempts_left", message: `Sisa ${left} percobaan`, value: left }],
      null,
      // Teks pesan sengaja tidak memuat angka: yang dibaca hanya value.
      "Kode salah",
    )
  it("sisa percobaan dari details attempts_left (usulan D385)", () => {
    expect(describeVerifyError(invalid(3))).toBe("Kode salah. Sisa 3 percobaan.")
    expect(describeVerifyError(invalid(0))).toBe("Kode salah. Kesempatan habis, tunggu sampai bisa dicoba lagi.")
    expect(describeVerifyError(invalid(null))).toBe("Kode salah.")
  })
  it("kedaluwarsa dan terkunci memakai peta kode", () => {
    expect(describeVerifyError(new ApiError(422, "VERIFICATION_CODE_EXPIRED"))).toBe("Kode sudah kedaluwarsa. Minta pelanggan membuat kode baru.")
    expect(describeVerifyError(new ApiError(429, "VERIFICATION_LOCKED"))).toMatch(/Terlalu banyak percobaan/)
  })
})
