import { afterEach, describe, expect, it } from "vitest"
import { formatJam, formatTanggal, formatTanggalJam, tanggalWita, witaToIso } from "./time"

describe("format waktu WITA", () => {
  it("contoh Design System Bagian 8", () => {
    const iso = "2026-11-17T06:00:00.000Z" // 14.00 WITA
    expect(formatTanggal(iso)).toBe("Sel, 17 Nov 2026")
    expect(formatJam(iso)).toBe("14.00 WITA")
    expect(formatTanggalJam(iso)).toBe("Sel, 17 Nov 2026, 14.00 WITA")
  })

  it("pergantian tanggal: 16.30 UTC sudah hari berikutnya di WITA", () => {
    const iso = "2026-11-17T16:30:00.000Z"
    expect(formatTanggalJam(iso)).toBe("Rab, 18 Nov 2026, 00.30 WITA")
  })

  it("tengah malam WITA tampil 00.00, bukan 24.00", () => {
    expect(formatJam("2026-11-17T16:00:00.000Z")).toBe("00.00 WITA")
  })
})

describe("witaToIso tidak bergantung zona waktu proses", () => {
  const asal = process.env.TZ
  afterEach(() => {
    process.env.TZ = asal
  })

  // Node membaca ulang process.env.TZ saat berubah, jadi Date lokal ikut zona ini selama test.
  it.each(["UTC", "Asia/Jakarta", "America/New_York", "Asia/Makassar"])("TZ=%s", (tz) => {
    process.env.TZ = tz
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(
      { UTC: 0, "Asia/Jakarta": -420, "America/New_York": 300, "Asia/Makassar": -480 }[tz],
    )
    expect(witaToIso("2026-11-20", "14:00")).toBe("2026-11-20T06:00:00.000Z")
    // Jam 07.30 WITA masih tanggal sebelumnya di UTC.
    expect(witaToIso("2026-11-20", "07:30")).toBe("2026-11-19T23:30:00.000Z")
    expect(tanggalWita(new Date("2026-11-19T16:30:00.000Z"))).toBe("2026-11-20")
  })

  it("isian tidak sah menjadi null", () => {
    expect(witaToIso("", "14:00")).toBeNull()
    expect(witaToIso("2026-11-20", "")).toBeNull()
    expect(witaToIso("2026-02-30", "10:00")).toBeNull()
    expect(witaToIso("2026-11-20", "24:00")).toBeNull()
  })
})
