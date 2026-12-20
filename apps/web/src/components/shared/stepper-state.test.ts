import { describe, expect, it } from "vitest"
import { stepCaption, stepState } from "./stepper-state"

const STEPS = [
  { id: "tipe", label: "Tipe usaha" },
  { id: "profil", label: "Profil usaha" },
  { id: "dokumen", label: "Dokumen" },
  { id: "status", label: "Status" },
]

describe("stepState (usulan D433)", () => {
  it("langkah aktif tetap aktif walau sudah lengkap", () => {
    expect(stepState(2, 2, true)).toBe("active")
    expect(stepState(2, 2, false)).toBe("active")
  })

  it("selain yang aktif: selesai atau berikutnya dari isDone, juga di alur tidak lurus", () => {
    expect(stepState(0, 2, true)).toBe("done")
    expect(stepState(3, 2, false)).toBe("upcoming")
    // Editor jasa: langkah sesudah yang aktif boleh sudah lengkap.
    expect(stepState(4, 1, true)).toBe("done")
  })
})

describe("stepCaption", () => {
  it("menyebut nomor, jumlah, dan nama langkah", () => {
    expect(stepCaption(STEPS, 1)).toBe("Langkah 2 dari 4: Profil usaha")
  })

  it("kosong untuk indeks di luar daftar", () => {
    expect(stepCaption(STEPS, 9)).toBe("")
  })
})
