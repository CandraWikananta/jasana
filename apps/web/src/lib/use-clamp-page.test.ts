import { describe, expect, it } from "vitest"
import { clampPage } from "./use-clamp-page"

describe("clampPage (H199)", () => {
  it("halaman di dalam jangkauan tidak dialihkan", () => {
    expect(clampPage(1, 1)).toBeNull()
    expect(clampPage(3, 3)).toBeNull()
    expect(clampPage(2, 5)).toBeNull()
  })
  it("halaman di atas jumlah halaman dialihkan ke halaman terakhir", () => {
    expect(clampPage(9, 3)).toBe(3)
    expect(clampPage(2, 1)).toBe(1)
  })
  it("jumlah halaman 0 dianggap satu halaman", () => {
    expect(clampPage(4, 0)).toBe(1)
    expect(clampPage(1, 0)).toBeNull()
  })
})
