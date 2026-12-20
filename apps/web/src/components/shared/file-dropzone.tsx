"use client"

import { CircleCheck, CircleX, FileText, Image as ImageIcon, LoaderCircle, Upload } from "lucide-react"
import { useCallback, useId, useState } from "react"
import { Button } from "@/components/ui/button"
import { ACTION_ICON } from "@/lib/action-icons"
import { formatUkuranBerkas } from "@/lib/format"
import { cn } from "@/lib/utils"

export type UploadStatus = "idle" | "uploading" | "done" | "error"

export interface UploadItem {
  key: string
  file: File
  status: UploadStatus
  /** Pesan dari error-messages.ts, hanya untuk status `error`. */
  error?: string
  /** false untuk penolakan yang pasti berulang (jenis berkas salah): tanpa tombol Coba lagi. */
  retryable?: boolean
  /** Label tombol ulang kalau bukan "Coba lagi", misalnya "Catat lagi" untuk foto yang sudah terunggah (usulan D364). */
  retryLabel?: string
}

/**
 * FileDropzone varian multipart (DS 6.2, usulan D297). Area seret adalah <label> untuk input berkas
 * asli yang tersembunyi secara visual, jadi bisa dijangkau Tab dan dibuka dengan Enter atau Spasi;
 * di HP cukup berfungsi sebagai tombol. Komponen ini hanya menampilkan dan mengumpulkan berkas:
 * penyaringan jenis, batas jumlah, dan unggahnya milik pemanggil.
 *
 * `preview` (usulan D352, PRD Frontend 5.8 "Pratinjau sebelum kirim"): berkas JPG dan PNG tampil sebagai
 * gambar kecil dari object URL lokal; PDF tetap ikon. URL dibuat dan dilepas oleh baris berkasnya sendiri,
 * jadi ikut dilepas saat berkas dihapus, diganti, keluar dari daftar setelah terunggah, atau halaman ditinggal.
 */
export function FileDropzone({
  items,
  onAdd,
  onRemove,
  onRetry,
  accept,
  hint,
  footer,
  disabled,
  inputRef,
  multiple = true,
  preview = false,
  label,
}: {
  items: UploadItem[]
  onAdd: (files: File[]) => void
  onRemove: (key: string) => void
  onRetry?: (key: string) => void
  accept: string
  /** Baris kecil di dalam area, misalnya "JPG, PNG, atau PDF". */
  hint: string
  /** Di bawah daftar, misalnya jatah bukti tersisa. */
  footer?: React.ReactNode
  disabled?: boolean
  inputRef?: React.Ref<HTMLInputElement>
  /** false untuk satu berkas per isian (dokumen verifikasi identitas usaha). */
  multiple?: boolean
  /** Gambar kecil untuk JPG dan PNG (usulan D352). */
  preview?: boolean
  /** Nama aksesibel isian berkas kalau satu halaman punya beberapa area unggah. */
  label?: string
}) {
  const [over, setOver] = useState(false)
  const hintId = useId()

  return (
    <div className="flex flex-col gap-3">
      <label
        onDragOver={(e) => {
          if (disabled) return
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          if (!disabled && e.dataTransfer.files.length > 0) onAdd([...e.dataTransfer.files])
        }}
        className={cn(
          "flex min-h-24 cursor-pointer touch-manipulation flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-5 text-center transition-colors",
          "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-card",
          over ? "border-brand bg-brand-subtle" : "border-border hover:bg-muted",
          disabled && "cursor-not-allowed opacity-50 hover:bg-transparent",
        )}
      >
        <input
          ref={inputRef}
          type="file"
          multiple={multiple}
          accept={accept}
          aria-label={label}
          disabled={disabled}
          aria-describedby={hintId}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])]
            // Dikosongkan supaya berkas yang sama bisa dipilih lagi setelah dihapus.
            e.target.value = ""
            if (files.length > 0) onAdd(files)
          }}
          className="sr-only"
        />
        <Upload aria-hidden className="size-5 text-muted-foreground" />
        <span className="text-sm font-semibold">
          Pilih <span className="hidden md:inline">atau seret </span>berkas
        </span>
        <span id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </span>
      </label>

      {items.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border" aria-label="Berkas terpilih">
          {items.map((item) => (
            <FileRow key={item.key} item={item} onRemove={onRemove} onRetry={onRetry} disabled={disabled} preview={preview} />
          ))}
        </ul>
      )}
      {footer && <p className="text-sm text-muted-foreground">{footer}</p>}
    </div>
  )
}

function FileRow({
  item,
  onRemove,
  onRetry,
  disabled,
  preview,
}: {
  item: UploadItem
  onRemove: (key: string) => void
  onRetry?: (key: string) => void
  disabled?: boolean
  preview?: boolean
}) {
  const { isPdf, isImage } = fileKind(item.file)
  const Icon = isPdf ? FileText : ImageIcon
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      {preview && isImage ? (
        <Thumbnail file={item.file} />
      ) : (
        <Icon aria-hidden className={cn("shrink-0 text-muted-foreground", preview ? "size-10 p-2.5" : "size-5")} />
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium" title={item.file.name}>
          {item.file.name}
        </span>
        {/* Ukuran dan status di satu baris di bawah nama, supaya tombol tetap di kanan di layar sempit.
            Status diumumkan sopan per baris (role=status). */}
        <span role="status" className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          <span className="tabular-nums">{formatUkuranBerkas(item.file.size)}</span>
          {item.status === "uploading" && (
            <>
              <span aria-hidden>·</span>
              <LoaderCircle aria-hidden className="size-3.5 animate-spin motion-reduce:animate-none" />
              Mengunggah…
            </>
          )}
          {item.status === "done" && (
            <>
              <span aria-hidden>·</span>
              <CircleCheck aria-hidden className="size-3.5 text-success" />
              <span className="font-medium text-success">Terunggah</span>
            </>
          )}
        </span>
        {item.status === "error" && (
          <span role="alert" className="flex items-start gap-1.5 text-xs font-medium text-destructive">
            <CircleX aria-hidden className="mt-px size-3.5 shrink-0" />
            {item.error ?? "Gagal diunggah"}
          </span>
        )}
      </span>
      <span className="flex shrink-0 items-center">
        {item.status === "error" && onRetry && item.retryable !== false && (
          <Button icon={ACTION_ICON.ulangi} type="button" variant="outline" size="md" className="px-3" disabled={disabled} onClick={() => onRetry(item.key)}>
            {item.retryLabel ?? "Coba lagi"}
            <span className="sr-only">{` ${item.file.name}`}</span>
          </Button>
        )}
        {(item.status === "idle" || item.status === "error") && (
          <Button icon={ACTION_ICON.hapus} type="button" variant="ghost" size="md" className="px-3" disabled={disabled} onClick={() => onRemove(item.key)}>
            Hapus<span className="sr-only">{` ${item.file.name}`}</span>
          </Button>
        )}
      </span>
    </li>
  )
}

/** Jenis berkas untuk ikon dan pratinjau. Tebakan dari browser, bukan pemeriksaan isi (itu tugas server). */
export function fileKind(file: File): { isPdf: boolean; isImage: boolean } {
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name)
  return { isPdf, isImage: !isPdf && (file.type === "image/jpeg" || file.type === "image/png") }
}

/**
 * Pratinjau dari object URL. Dibuat dan dilepas lewat ref callback (React 19 menjalankan cleanup-nya saat
 * berkas berganti atau gambar dilepas), jadi tanpa state dan tetap benar saat StrictMode memanggilnya dua kali.
 */
export function Thumbnail({ file, className }: { file: File; className?: string }) {
  // Jenis dari browser hanya tebakan dari ekstensi: berkas teks bernama .jpg gagal dimuat, jadi kembali ke ikon.
  const [broken, setBroken] = useState(false)
  const attach = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img) return
      const url = URL.createObjectURL(file)
      img.src = url
      return () => URL.revokeObjectURL(url)
    },
    [file],
  )
  if (broken) return <ImageIcon aria-hidden className={cn("size-10 shrink-0 p-2.5 text-muted-foreground", className)} />
  return (
    // eslint-disable-next-line @next/next/no-img-element -- object URL lokal milik browser, bukan berkas dari server
    <img
      ref={attach}
      alt={file.name}
      width={40}
      height={40}
      onError={() => setBroken(true)}
      className={cn("size-10 shrink-0 rounded-sm border border-border object-cover", className)}
    />
  )
}
