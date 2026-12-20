"use client"

import { useState } from "react"
import type { UploadItem } from "@/components/shared/file-dropzone"
import { isAcceptedEvidence, tooLargeMessage } from "@/features/orders/evidence"
import { usePublicSettings } from "@/features/settings/queries"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import type { KycDocumentType } from "@/types/api/admin"
import type { KycUploadResult } from "@/types/api/provider"
import { uploadKycDocument } from "./api"
import { useRefreshProvider } from "./queries"

/** Kode yang berarti pengajuan sudah berubah di server (diputus admin, apply ulang di tab lain): berhenti dan muat ulang. */
const STATE_CHANGED = new Set(["PROVIDER_STATE_CONFLICT", "NOT_FOUND"])
/** Penolakan yang pasti berulang untuk berkas yang sama, jadi tanpa Coba lagi. */
const FINAL = new Set(["PAYLOAD_TOO_LARGE", "UNSUPPORTED_FILE_TYPE", "VALIDATION_ERROR"])

let seq = 0

export interface UploadOutcome {
  /** Seluruh berkas yang diminta sudah terunggah. */
  ok: boolean
  /** Pesan untuk di atas formulir saat pengajuan berubah di server. */
  stateChanged: string | null
  last: KycUploadResult | null
}

/**
 * Antrean unggah dokumen verifikasi identitas usaha: satu berkas per isian, satu request per berkas,
 * berurutan (pola antrean bukti komplain, usulan D297). Jenis dicek di client hanya untuk kenyamanan (FE12);
 * batas ukuran dari GET /settings `kyc_document_max_size_mb` hanya untuk teks (D332), penolakannya tetap 413.
 *
 * R5 (usulan D435): dipasang di induk halaman pendaftaran, jadi berkas terpilih selamat saat pemilik pindah ke
 * langkah data usaha lalu kembali. Berkasnya tetap hanya di memori tab. Urutan unggah ditentukan pemanggil
 * (uploadOrder); unggahan BERHENTI di kegagalan pertama, supaya dokumen wajib terakhir tidak terkirim sebelum
 * yang lain, dan berkas yang belum terkirim tetap di antrean untuk Kirim berikutnya.
 */
export function useKycUpload() {
  const refresh = useRefreshProvider()
  const maxMb = usePublicSettings().data?.kyc_document_max_size_mb
  const [items, setItems] = useState<Record<string, UploadItem>>({})
  const [busy, setBusy] = useState(false)

  const patch = (slot: string, next: Partial<UploadItem>) =>
    setItems((all) => (all[slot] ? { ...all, [slot]: { ...all[slot]!, ...next } } : all))

  /** Berkas baru untuk isian itu, menggantikan yang lama. */
  function stage(slot: string, file: File) {
    const key = `dokumen-${++seq}`
    setItems((all) => ({
      ...all,
      [slot]: isAcceptedEvidence(file)
        ? { key, file, status: "idle" }
        : { key, file, status: "error", error: getErrorMessage("UNSUPPORTED_FILE_TYPE"), retryable: false },
    }))
  }

  function remove(slot: string) {
    setItems((all) => {
      const next = { ...all }
      delete next[slot]
      return next
    })
  }

  /** Berkas isian itu siap dikirim: dipilih dan belum gagal secara final. */
  const ready = (slot: string) => {
    const item = items[slot]
    return Boolean(item && (item.status === "idle" || (item.status === "error" && item.retryable !== false)))
  }

  async function upload(jobs: { slot: string; type: KycDocumentType }[]): Promise<UploadOutcome> {
    setBusy(true)
    let last: KycUploadResult | null = null
    let ok = true
    let stateChanged: string | null = null
    let changed = false
    try {
      for (const { slot, type } of jobs) {
        const item = items[slot]
        if (!item || !ready(slot)) continue
        patch(slot, { status: "uploading", error: undefined })
        try {
          last = await uploadKycDocument(type, item.file)
          patch(slot, { status: "done" })
          changed = true
        } catch (error) {
          ok = false
          const code = error instanceof ApiError ? error.code : null
          if (code && STATE_CHANGED.has(code)) {
            patch(slot, { status: "idle" })
            stateChanged = getErrorMessage(code)
            changed = true
            break
          }
          patch(slot, {
            status: "error",
            error: code === "PAYLOAD_TOO_LARGE" ? tooLargeMessage(maxMb) : getErrorMessage(code),
            retryable: !(code && FINAL.has(code)),
          })
          break
        }
      }
      if (changed) {
        await refresh()
        // Dokumen yang terunggah kini tampil dari server, jadi barisnya dibuang dari antrean.
        setItems((all) => Object.fromEntries(Object.entries(all).filter(([, item]) => item.status !== "done")))
      }
    } finally {
      setBusy(false)
    }
    return { ok, stateChanged, last }
  }

  return { items, maxMb, busy, stage, remove, ready, upload }
}
