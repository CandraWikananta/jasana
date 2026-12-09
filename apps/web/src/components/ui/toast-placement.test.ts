import { describe, expect, it } from "vitest"
import { toastPlacement, TOAST_TOP_SELECTOR } from "./toast-placement"

describe("toastPlacement (H151, H188)", () => {
  it("di HP dengan dialog atau sheet terbuka toast pindah ke atas tengah", () => {
    expect(toastPlacement(true)).toBe("top-center")
  })
  it("selain itu tetap kanan bawah (selebar layar di HP)", () => {
    expect(toastPlacement(false)).toBe("bottom-right")
  })
  it("hanya isi dialog yang sedang terbuka yang dihitung", () => {
    expect(TOAST_TOP_SELECTOR).toContain('[data-state="open"]')
  })
})
