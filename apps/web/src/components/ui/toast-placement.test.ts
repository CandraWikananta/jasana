import { describe, expect, it } from "vitest"
import { toastPlacement, TOAST_TOP_SELECTOR } from "./toast-placement"

describe("toastPlacement", () => {
  it("di HP dengan dialog atau sheet terbuka toast pindah ke atas tengah (H151, H188)", () => {
    expect(toastPlacement({ desktop: false, narrowModal: true })).toBe("top-center")
  })
  it("di HP tanpa dialog tetap di bawah, selebar layar", () => {
    expect(toastPlacement({ desktop: false, narrowModal: false })).toBe("bottom-right")
  })
  it("mulai md selalu kanan atas (usulan D428)", () => {
    expect(toastPlacement({ desktop: true, narrowModal: false })).toBe("top-right")
  })
  it("hanya isi dialog yang sedang terbuka yang dihitung", () => {
    expect(TOAST_TOP_SELECTOR).toContain('[data-state="open"]')
  })
})
