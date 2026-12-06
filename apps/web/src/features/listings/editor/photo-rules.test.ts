import { describe, expect, it } from "vitest"
import { ApiError } from "@/lib/api-error"
import { movePhoto, photoRecordRejection, photoRejection, photoToFront } from "./photo-rules"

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

describe("photoRecordRejection (usulan D379)", () => {
  it("413 dan 422 UNSUPPORTED_FILE_TYPE dari pencatatan: ditolak, pesannya menjelaskan sebabnya", () => {
    expect(photoRecordRejection(new ApiError(413, "PAYLOAD_TOO_LARGE"))).toBe("Foto ditolak. Ukurannya lebih dari 5 MB.")
    expect(photoRecordRejection(new ApiError(422, "UNSUPPORTED_FILE_TYPE"))).toBe("Foto ditolak. Isi berkasnya bukan foto JPG, PNG, atau WebP.")
  })

  it("galat lain boleh dicatat lagi", () => {
    expect(photoRecordRejection(new ApiError(502, "STORAGE_UPLOAD_FAILED"))).toBeNull()
    expect(photoRecordRejection(new ApiError(0, null))).toBeNull()
    expect(photoRecordRejection(new ApiError(422, "VALIDATION_ERROR"))).toBeNull()
    expect(photoRecordRejection(new Error("lain"))).toBeNull()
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
