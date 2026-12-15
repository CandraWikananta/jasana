import { describe, expect, it } from "vitest"
import { ADDRESSES_HREF, addressReturn, newAddressHref } from "./address-return"

describe("addressReturn (usulan D429)", () => {
  it("kembali ke formulir pesan yang menautkannya", () => {
    const next = new URL(newAddressHref("abc"), "http://x.test").searchParams.get("next")
    expect(addressReturn(next)).toEqual({ href: "/pesan/abc", label: "Kembali ke formulir pesan" })
  })

  it("tujuan lain, termasuk situs luar dan jalur yang dinaikkan, kembali ke daftar", () => {
    for (const next of [null, "", "/admin", "/pesanan/abc", "//evil.test/pesan/", "https://evil.test/pesan/a", "/pesan/../admin"]) {
      expect(addressReturn(next).href, String(next)).toBe(ADDRESSES_HREF)
    }
  })
})
