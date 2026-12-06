import { describe, expect, it } from "vitest"
import { movePhoto, photoRejection, photoToFront } from "./photo-rules"

const file = (type: string, bytes: number) => new File([new Uint8Array(bytes)], "foto", { type })

describe("photoRejection", () => {
  it("jenis JPEG, PNG, WebP saja; SVG dan PDF ditolak", () => {
    expect(photoRejection(file("image/jpeg", 10))).toBeNull()
    expect(photoRejection(file("image/webp", 10))).toBeNull()
    expect(photoRejection(file("image/svg+xml", 10))).toBe("Pilih foto JPG, PNG, atau WebP.")
    expect(photoRejection(file("application/pdf", 10))).toBe("Pilih foto JPG, PNG, atau WebP.")
  })

  it("batas 5 MB bucket, tepat 5 MB masih boleh", () => {
    expect(photoRejection(file("image/png", 5 * 1024 * 1024))).toBeNull()
    expect(photoRejection(file("image/png", 5 * 1024 * 1024 + 1))).toBe("Ukuran foto paling besar 5 MB.")
  })
})

describe("urutan foto", () => {
  const ids = ["a", "b", "c"]
  it("naik dan turun satu langkah, di tepi tidak berubah", () => {
    expect(movePhoto(ids, 1, -1)).toEqual(["b", "a", "c"])
    expect(movePhoto(ids, 1, 1)).toEqual(["a", "c", "b"])
    expect(movePhoto(ids, 0, -1)).toBe(ids)
    expect(movePhoto(ids, 2, 1)).toBe(ids)
  })

  it("jadikan utama memindahkan ke depan tanpa mengacak yang lain", () => {
    expect(photoToFront(ids, 2)).toEqual(["c", "a", "b"])
    expect(photoToFront(ids, 0)).toBe(ids)
  })
})
