"use client"

import { CircleCheck, CircleX, FileText, Image as ImageIcon, LoaderCircle, Upload } from "lucide-react"
import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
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
}

/**
 * FileDropzone varian multipart (DS 6.2, usulan D297). Area seret adalah <label> untuk input berkas
 * asli yang tersembunyi secara visual, jadi bisa dijangkau Tab dan dibuka dengan Enter atau Spasi;
 * di HP cukup berfungsi sebagai tombol. Komponen ini hanya menampilkan dan mengumpulkan berkas:
 * penyaringan jenis, batas jumlah, dan unggahnya milik pemanggil.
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
          multiple
          accept={accept}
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
            <FileRow key={item.key} item={item} onRemove={onRemove} onRetry={onRetry} disabled={disabled} />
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
}: {
  item: UploadItem
  onRemove: (key: string) => void
  onRetry?: (key: string) => void
  disabled?: boolean
}) {
  const Icon = item.file.type === "application/pdf" || /\.pdf$/i.test(item.file.name) ? FileText : ImageIcon
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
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
          <Button type="button" variant="outline" size="md" className="px-3" disabled={disabled} onClick={() => onRetry(item.key)}>
            Coba lagi<span className="sr-only">{` ${item.file.name}`}</span>
          </Button>
        )}
        {(item.status === "idle" || item.status === "error") && (
          <Button type="button" variant="ghost" size="md" className="px-3" disabled={disabled} onClick={() => onRemove(item.key)}>
            Hapus<span className="sr-only">{` ${item.file.name}`}</span>
          </Button>
        )}
      </span>
    </li>
  )
}
