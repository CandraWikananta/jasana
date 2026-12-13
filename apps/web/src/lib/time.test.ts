import { afterEach, describe, expect, it } from "vitest"
import { bulanWita, dariKunciBulan, formatJam, formatRelatif, formatTanggal, formatTanggalJam, formatTanggalKalender, formatTanggalPendek, pilihanBulanWita, tanggalWita, witaToIso, pilihanJam, pilihanTanggal } from "./time"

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

describe("bulan WITA untuk laporan admin", () => {
  it("30 Nov 16.00 UTC sudah 1 Desember WITA, jadi bulannya Desember", () => {
    expect(bulanWita(new Date("2026-11-30T16:00:00.000Z"))).toEqual({
      kunci: "2026-12",
      from: "2026-12-01",
      to: "2026-12-31",
      label: "Desember 2026",
    })
  })

  it("semenit sebelumnya masih November", () => {
    expect(bulanWita(new Date("2026-11-30T15:59:59.999Z")).kunci).toBe("2026-11")
  })

  it("31 Des 15.59 UTC masih Desember, 16.00 UTC sudah Januari tahun berikutnya", () => {
    expect(bulanWita(new Date("2026-12-31T15:59:59.000Z")).kunci).toBe("2026-12")
    expect(bulanWita(new Date("2026-12-31T16:00:00.000Z"))).toMatchObject({ kunci: "2027-01", from: "2027-01-01", to: "2027-01-31" })
  })

  it("mundur melewati pergantian tahun", () => {
    const now = new Date("2027-01-10T04:00:00.000Z")
    expect(bulanWita(now, 1).kunci).toBe("2026-12")
    expect(bulanWita(now, 13).kunci).toBe("2025-12")
  })

  it("Februari kabisat 29 hari, bukan kabisat 28", () => {
    expect(dariKunciBulan("2028-02")?.to).toBe("2028-02-29")
    expect(dariKunciBulan("2027-02")?.to).toBe("2027-02-28")
    expect(dariKunciBulan("2026-11")?.to).toBe("2026-11-30")
  })

  it("kunci bulan tidak sah ditolak", () => {
    for (const kunci of ["2026-13", "2026-00", "2026-1", "26-12", "", "2026-12-01"]) expect(dariKunciBulan(kunci)).toBeNull()
  })

  it("dua belas pilihan, bulan berjalan lebih dulu", () => {
    const pilihan = pilihanBulanWita(new Date("2026-12-01T02:00:00.000Z"))
    expect(pilihan).toHaveLength(12)
    expect(pilihan[0]!.kunci).toBe("2026-12")
    expect(pilihan[11]!.kunci).toBe("2026-01")
  })

  it("tanggal kalender laporan tampil tanpa bergeser hari", () => {
    expect(formatTanggalKalender("2026-12-01")).toBe("Sel, 1 Des 2026")
  })
})

describe("formatRelatif (DS 8)", () => {
  const now = new Date("2026-12-06T06:00:00.000Z")
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString()

  it("di bawah 7 hari relatif, setelahnya tanggal dan jam WITA", () => {
    expect(formatRelatif(ago(30_000), now)).toBe("Baru saja")
    expect(formatRelatif(ago(5 * 60_000), now)).toBe("5 menit lalu")
    expect(formatRelatif(ago(59 * 60_000), now)).toBe("59 menit lalu")
    expect(formatRelatif(ago(3 * 3_600_000), now)).toBe("3 jam lalu")
    expect(formatRelatif(ago(2 * 86_400_000), now)).toBe("2 hari lalu")
    expect(formatRelatif(ago(7 * 86_400_000), now)).toBe("Min, 29 Nov 2026, 14.00 WITA")
  })

  it("jam perangkat yang tertinggal tidak menghasilkan angka negatif", () => {
    expect(formatRelatif(new Date(now.getTime() + 120_000).toISOString(), now)).toBe("Baru saja")
  })
})

describe("pilihan jadwal (H165)", () => {
  it("tanggal mulai hari ini WITA, melewati akhir bulan dan tahun", () => {
    const list = pilihanTanggal("2026-12-30", 4)
    expect(list.map((d) => d.value)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"])
    expect(list[0]!.label).toBe("Rab, 30 Des 2026 (hari ini)")
    expect(list[1]!.label).toBe("Kam, 31 Des 2026 (besok)")
    expect(list[2]!.label).toBe("Jum, 1 Jan 2027")
  })
  it("29 Februari hanya ada di tahun kabisat", () => {
    expect(pilihanTanggal("2028-02-28", 2).map((d) => d.value)).toEqual(["2028-02-28", "2028-02-29"])
    expect(pilihanTanggal("2027-02-28", 2).map((d) => d.value)).toEqual(["2027-02-28", "2027-03-01"])
  })
  it("jam 24 jam per 15 menit, nilai cocok untuk witaToIso", () => {
    const slots = pilihanJam()
    expect(slots).toHaveLength(96)
    expect(slots[0]).toEqual({ value: "00:00", label: "00.00" })
    expect(slots[41]).toEqual({ value: "10:15", label: "10.15" })
    expect(slots.at(-1)).toEqual({ value: "23:45", label: "23.45" })
    expect(witaToIso("2026-12-30", slots[41]!.value)).toBe("2026-12-30T02:15:00.000Z")
  })
})

describe("formatTanggalPendek (sumbu grafik laporan)", () => {
  it("menulis tanggal kalender WITA tanpa geser zona", () => {
    expect(formatTanggalPendek("2026-12-05")).toBe("5 Des")
    expect(formatTanggalPendek("2026-01-31")).toBe("31 Jan")
  })
})
