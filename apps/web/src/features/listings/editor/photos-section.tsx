"use client"

import { ArrowDown, ArrowUp, Trash2 } from "lucide-react"
import Image from "next/image"
import { useState } from "react"
import { toast } from "sonner"
import { FileDropzone, type UploadItem } from "@/components/shared/file-dropzone"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-error"
import { UNKNOWN_ERROR_MESSAGE } from "@/lib/error-messages"
import { formatAngka } from "@/lib/format"
import type { ListingPhoto, OwnerListing } from "@/types/api/listing"
import { addListingPhoto, createPhotoUploadUrl, deleteListingPhoto, putPhotoToStorage, reorderListingPhotos } from "../api"
import { isPhotoType, movePhoto, PHOTO_ACCEPT, PHOTO_MAX_MB, photoRecordRejection, photoRejection, photoToFront } from "./photo-rules"
import { useRegisterSave, useReportDirty } from "./unsaved-guard"

/** Berkas di antrean. `fileUrl` terisi setelah PUT ke Storage berhasil: sejak itu yang diulang hanya pencatatannya. */
type Queued = UploadItem & { fileUrl?: string }

const NOT_RECORDED = "Foto sudah terunggah, tapi belum tercatat di jasa ini."

let seq = 0

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : UNKNOWN_ERROR_MESSAGE)

/**
 * Foto jasa (PRD Frontend 5.9 bagian 5, usulan D364). Setiap berkas: signed URL, PUT ke Storage, lalu SELALU
 * dicatat lewat POST photos (D80, aturan web 12), satu per satu. Gagal di tengah tidak diam-diam: berkas yang
 * sudah di Storage tetap di antrean dengan "Catat lagi" sampai tercatat atau dibuang pemilik.
 */
export function PhotosSection({ listing, onSaved }: { listing: OwnerListing; onSaved: (listing: OwnerListing) => Promise<void> }) {
  const [queue, setQueue] = useState<Queued[]>([])
  const [running, setRunning] = useState(false)
  const photos = [...listing.photos].sort((a, b) => a.display_order - b.display_order)
  useReportDirty("foto", running || queue.some((item) => item.status === "idle" || Boolean(item.fileUrl)))
  // "Simpan dan lanjut" (R5): foto langsung diunggah saat dipilih, jadi yang tersisa hanya foto yang belum tercatat
  // dan bisa diulang. Selama unggahan berjalan, belum bisa lanjut.
  useRegisterSave("foto", async () => {
    if (running) {
      toast("Tunggu unggahan foto selesai dulu.")
      return false
    }
    return run(queue.filter((item) => item.status === "error" && item.retryable !== false))
  })

  const patch = (key: string, next: Partial<Queued>) => setQueue((all) => all.map((item) => (item.key === key ? { ...item, ...next } : item)))
  const drop = (key: string) => setQueue((all) => all.filter((item) => item.key !== key))

  /** true kalau fotonya tercatat. */
  async function process(job: Queued): Promise<boolean> {
    patch(job.key, { status: "uploading", error: undefined })
    let fileUrl = job.fileUrl
    if (!fileUrl) {
      try {
        // Jenis sudah disaring photoRejection sebelum masuk antrean, jadi cabang lain tidak pernah terjadi.
        if (!isPhotoType(job.file.type)) throw new Error("jenis foto tidak didukung")
        const signed = await createPhotoUploadUrl(job.file.type)
        await putPhotoToStorage(signed.upload_url, job.file)
        fileUrl = signed.file_url
      } catch (error) {
        // 4xx dari Storage berarti bucket menolak berkasnya (jenis atau ukuran), jadi mengulang tidak menolong.
        const rejected = error instanceof ApiError && error.code === "STORAGE_UPLOAD_FAILED" && error.status >= 400 && error.status < 500
        patch(job.key, {
          status: "error",
          error: rejected ? `Foto ditolak penyimpanan. Pakai JPG, PNG, atau WebP paling besar ${PHOTO_MAX_MB} MB.` : errorText(error),
          retryable: !rejected,
        })
        return false
      }
    }
    try {
      await onSaved(await addListingPhoto(listing.id, fileUrl))
      drop(job.key)
      return true
    } catch (error) {
      // Isi berkas ditolak server (usulan D379): berkasnya dilepas, dibersihkan cron berkas yatim.
      const rejected = photoRecordRejection(error)
      if (rejected) {
        patch(job.key, { status: "error", fileUrl: undefined, error: rejected, retryable: false })
        return false
      }
      patch(job.key, { status: "error", fileUrl, error: `${NOT_RECORDED} ${errorText(error)}`, retryable: true, retryLabel: "Catat lagi" })
      return false
    }
  }

  /** true kalau seluruh foto antrean itu tercatat. */
  async function run(jobs: Queued[]): Promise<boolean> {
    if (jobs.length === 0) return true
    setRunning(true)
    let ok = true
    try {
      for (const job of jobs) ok = (await process(job)) && ok
    } finally {
      setRunning(false)
    }
    return ok
  }

  function add(files: File[]) {
    const staged: Queued[] = files.map((file) => {
      const rejection = photoRejection(file)
      const key = `foto-${++seq}`
      return rejection ? { key, file, status: "error", error: rejection, retryable: false } : { key, file, status: "idle" }
    })
    setQueue((all) => [...all, ...staged])
    void run(staged.filter((item) => item.status === "idle"))
  }

  function remove(key: string) {
    const item = queue.find((q) => q.key === key)
    drop(key)
    if (item?.fileUrl) toast("Foto yang belum tercatat tidak dipakai jasa ini. Berkasnya dibersihkan otomatis oleh sistem.")
  }

  return (
    <div className="flex flex-col gap-5">
      <FileDropzone
        items={queue}
        onAdd={add}
        onRemove={remove}
        onRetry={(key) => {
          const item = queue.find((q) => q.key === key)
          if (item) void run([item])
        }}
        accept={PHOTO_ACCEPT}
        hint={`JPG, PNG, atau WebP, paling besar ${PHOTO_MAX_MB} MB per foto`}
        label="Tambah foto jasa"
        disabled={running}
        preview
      />
      <SavedPhotos listing={listing} photos={photos} locked={running} onSaved={onSaved} />
    </div>
  )
}

function SavedPhotos({
  listing,
  photos,
  locked,
  onSaved,
}: {
  listing: OwnerListing
  photos: ListingPhoto[]
  locked: boolean
  onSaved: (listing: OwnerListing) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [announce, setAnnounce] = useState("")
  const [removing, setRemoving] = useState<{ photo: ListingPhoto; index: number } | null>(null)
  const ids = photos.map((p) => p.id)
  const disabled = busy || locked

  async function reorder(next: string[], message: string) {
    if (next === ids) return
    setBusy(true)
    try {
      await onSaved(await reorderListingPhotos(listing.id, next))
      setAnnounce(message)
    } catch (error) {
      toast.error(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  async function confirmRemove() {
    if (!removing) return
    setBusy(true)
    try {
      await onSaved(await deleteListingPhoto(listing.id, removing.photo.id))
      toast.success(removing.index === 0 && photos.length > 1 ? "Foto dihapus. Foto berikutnya menjadi foto utama." : "Foto dihapus.")
      setRemoving(null)
    } catch (error) {
      toast.error(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  if (photos.length === 0) {
    return <p className="text-sm text-muted-foreground">Belum ada foto. Foto pertama yang kamu unggah menjadi foto utama di hasil pencarian.</p>
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">
        {formatAngka(photos.length)} foto. Foto pertama menjadi foto utama di hasil pencarian.
      </p>
      <ol aria-label="Foto jasa" className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
        {photos.map((photo, index) => {
          const n = index + 1
          return (
            <li key={photo.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="relative aspect-4/3 w-24 shrink-0 overflow-hidden rounded-md bg-muted">
                <Image src={photo.file_url} alt={`Foto ${n} ${listing.title}`} fill sizes="96px" loading="eager" className="object-cover" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                <span className="text-sm font-medium">Foto {n}</span>
                {index === 0 && <Badge tone="info">Foto utama</Badge>}
              </div>
              {/* Ponsel: tombol selalu di baris sendiri, supaya setiap foto berbentuk sama. */}
              <div className="flex w-full flex-wrap items-center gap-1 sm:w-auto">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Naikkan foto ${n}`}
                  disabled={disabled || index === 0}
                  onClick={() => void reorder(movePhoto(ids, index, -1), `Foto ${n} sekarang urutan ${n - 1}.`)}
                >
                  <ArrowUp aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Turunkan foto ${n}`}
                  disabled={disabled || index === photos.length - 1}
                  onClick={() => void reorder(movePhoto(ids, index, 1), `Foto ${n} sekarang urutan ${n + 1}.`)}
                >
                  <ArrowDown aria-hidden />
                </Button>
                {index > 0 && (
                  <Button variant="outline" size="sm" disabled={disabled} onClick={() => void reorder(photoToFront(ids, index), `Foto ${n} sekarang foto utama.`)}>
                    Jadikan utama<span className="sr-only">{` foto ${n}`}</span>
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Hapus foto ${n}`}
                  className="text-destructive hover:text-destructive"
                  disabled={disabled}
                  onClick={() => setRemoving({ photo, index })}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            </li>
          )
        })}
      </ol>
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>
      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && !busy && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus foto {removing ? removing.index + 1 : ""}?</AlertDialogTitle>
            <AlertDialogDescription>
              {removing?.index === 0 && photos.length > 1
                ? "Ini foto utama. Setelah dihapus, foto berikutnya menjadi foto utama di hasil pencarian."
                : "Foto ini hilang dari halaman jasamu."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Kembali</AlertDialogCancel>
            <Button icon={ACTION_ICON.hapus} variant="destructive" loading={busy} onClick={() => void confirmRemove()}>
              {busy ? "Menghapus…" : "Hapus foto"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
