import { describe, expect, it } from "vitest"
import { headerAccountView } from "./header-account-state"

describe("headerAccountView (H138)", () => {
  it("tamu biasa melihat Masuk, tamu tertunda melihat Coba lagi", () => {
    expect(headerAccountView("guest", false)).toBe("login")
    expect(headerAccountView("guest", true)).toBe("retry")
  })
  it("status belum diketahui tetap kerangka, akun masuk tetap menu akun", () => {
    expect(headerAccountView("unknown", true)).toBe("skeleton")
    expect(headerAccountView("authenticated", true)).toBe("account")
  })
})
