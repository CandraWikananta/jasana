"use client"

import { useState } from "react"
import { FileDropzone, type UploadItem } from "@/components/shared/file-dropzone"
import { RatingInput } from "@/components/shared/rating-input"
import { EVIDENCE_ACCEPT } from "@/features/orders/evidence"

// Peraga RatingInput (usulan D294) dan FileDropzone multipart (usulan D297). Status unggah dipaksa
// tampil lewat berkas contoh; berkas yang dipilih di sini tidak dikirim ke mana pun.
const sample = (name: string, size: number, type: string) => new File([new Uint8Array(size)], name, { type })

const SAMPLES: UploadItem[] = [
  { key: "a", file: sample("foto-ac.jpg", 1_250_000, "image/jpeg"), status: "idle" },
  { key: "b", file: sample("nota-servis.pdf", 240_000, "application/pdf"), status: "uploading" },
  { key: "c", file: sample("bocor.png", 3_100_000, "image/png"), status: "done" },
  { key: "d", file: sample("video.mov", 9_000_000, "video/quicktime"), status: "error", error: "Jenis berkas tidak didukung. Gunakan JPG, PNG, atau PDF.", retryable: false },
  { key: "e", file: sample("kipas.jpg", 800_000, "image/jpeg"), status: "error", error: "Berkas gagal diunggah. Coba lagi." },
]

export function ReviewEvidenceDemo() {
  const [rating, setRating] = useState<number | null>(null)
  const [items, setItems] = useState(SAMPLES)
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="flex flex-col gap-6 rounded-lg border border-border bg-card p-4">
        <RatingInput name="demo-rating" value={rating} onChange={setRating} />
        <RatingInput name="demo-rating-error" value={null} onChange={() => {}} error="Pilih rating dulu" />
      </div>
      <div className="rounded-lg border border-border bg-card p-4">
        <FileDropzone
          items={items}
          accept={EVIDENCE_ACCEPT}
          hint="JPG, PNG, atau PDF"
          onAdd={(files) => setItems((l) => [...l, ...files.map((file, i) => ({ key: `n${Date.now()}${i}`, file, status: "idle" as const }))])}
          onRemove={(key) => setItems((l) => l.filter((i) => i.key !== key))}
          onRetry={() => {}}
          footer="Kamu sudah mengunggah 2 dari 5 bukti."
        />
      </div>
    </div>
  )
}
