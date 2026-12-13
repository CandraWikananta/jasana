import { describe, expect, it } from "vitest"
import { shouldDeferReveal } from "./reveal"

describe("shouldDeferReveal (usulan D406)", () => {
  it("elemen di bawah lipatan ditunda sampai masuk layar", () => {
    expect(shouldDeferReveal(900, 800, false)).toBe(true)
    expect(shouldDeferReveal(800, 800, false)).toBe(true)
  })

  it("elemen yang sudah terlihat saat dimuat tidak disembunyikan, jadi isi SSR tidak berkedip", () => {
    expect(shouldDeferReveal(799, 800, false)).toBe(false)
    expect(shouldDeferReveal(-120, 800, false)).toBe(false)
  })

  it("prefers-reduced-motion: tidak ada yang ditunda", () => {
    expect(shouldDeferReveal(2000, 800, true)).toBe(false)
  })
})
