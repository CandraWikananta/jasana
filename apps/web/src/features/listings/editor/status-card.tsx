"use client"

import { Circle, CircleCheck, ImageOff } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useId, useRef, useState } from "react"
import { toast } from "sonner"
import { EnumBadge } from "@/components/shared/status-badge"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { FormAlert } from "@/features/auth/components/form-alert"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-error"
import { getErrorMessage, UNKNOWN_ERROR_MESSAGE } from "@/lib/error-messages"
import { LISTING_STATUS_META } from "@/lib/enum-labels"
import { cn } from "@/lib/utils"
import type { Attribute } from "@/types/api/catalog"
import type { OwnerListing } from "@/types/api/listing"
import type { ProviderType } from "@/types/api/provider"
import { updateListing } from "../api"
import { useDeleteListing } from "../queries"
import { OPTIONS_INCOMPLETE } from "./listing-schemas"
import { canPublish, publishRules, SECTION_ANCHOR } from "./publish-rules"
import { useEditorDirty } from "./unsaved-guard"

/** Galat PATCH status ke kalimat untuk pemilik. Penentu syarat tetap server (D92). */
function publishErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return UNKNOWN_ERROR_MESSAGE
  if (error.code === "ATTRIBUTE_VALIDATION_FAILED") {
    return error.details.some((d) => d.path.startsWith("option_prices."))
      ? OPTIONS_INCOMPLETE
      : "Spesifikasi jasa ini belum lengkap atau memuat nilai yang sudah dinonaktifkan admin. Periksa bagian Info jasa."
  }
  if (error.code === "VALIDATION_ERROR" && error.details.some((d) => d.path === "status")) {
    return "Jenis jasa ini sedang dinonaktifkan admin, jadi jasa belum bisa ditayangkan."
  }
  return error.message
}

/**
 * Kartu status dan syarat tayang (PRD Frontend 5.9 bagian 8, usulan D361). Status hanya ACTIVE atau INACTIVE
 * lewat PATCH (D94); PATCH berisi status saja tetap boleh untuk jasa yang perlu dilengkapi (D97).
 */
export function StatusCard({
  listing,
  defs,
  providerType,
  onSaved,
}: {
  listing: OwnerListing
  defs: Attribute[] | null
  providerType: ProviderType
  onSaved: (listing: OwnerListing) => Promise<void>
}) {
  const headingId = useId()
  const rulesId = useId()
  const { dirty } = useEditorDirty()
  const rules = publishRules({ listing, defs, providerType, dirty })
  const ready = canPublish(listing, rules)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [confirmOff, setConfirmOff] = useState(false)
  const failureRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (failure) failureRef.current?.focus()
  }, [failure])

  async function setStatus(status: "ACTIVE" | "INACTIVE") {
    setFailure(null)
    setBusy(true)
    try {
      await onSaved(await updateListing(listing.id, { status }))
      toast.success(status === "ACTIVE" ? "Jasa ditayangkan. Pelanggan sudah bisa menemukannya." : "Jasa dinonaktifkan.")
    } catch (error) {
      setFailure(publishErrorMessage(error))
    } finally {
      setBusy(false)
      setConfirmOff(false)
    }
  }

  const publishable = listing.status === "DRAFT" || listing.status === "INACTIVE"

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:p-5 xl:sticky xl:top-24">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={headingId} className="text-h3 font-semibold">
          Status jasa
        </h2>
        <EnumBadge meta={LISTING_STATUS_META[listing.status]} />
      </div>

      {failure && (
        <FormAlert tone="destructive" ref={failureRef}>
          {failure}
        </FormAlert>
      )}

      {listing.status === "SUSPENDED" ? (
        <p className="text-sm text-muted-foreground">
          Admin menangguhkan jasa ini, jadi tidak tampil di pencarian dan tidak bisa ditayangkan dari sini.
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">{listing.status === "ACTIVE" ? "Syarat tayang" : "Sebelum ditayangkan"}</p>
            <ul id={rulesId} className="flex flex-col gap-2">
              {rules.map((rule) => (
                <li key={rule.id} className="flex items-start gap-2 text-sm">
                  {rule.met ? (
                    <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                  ) : (
                    <Circle aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  )}
                  <span className={cn("min-w-0 flex-1", rule.met ? "text-muted-foreground" : "font-medium")}>
                    <span className="sr-only">{rule.met ? "Terpenuhi: " : "Belum: "}</span>
                    {rule.label}
                  </span>
                  {!rule.met && rule.section && (
                    <a
                      href={`#${SECTION_ANCHOR[rule.section]}`}
                      className="shrink-0 font-medium text-brand-strong underline underline-offset-3 hover:text-brand-subtle-foreground"
                    >
                      Buka<span className="sr-only">{` bagian untuk: ${rule.label}`}</span>
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
          {listing.photos.length === 0 && (
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <ImageOff aria-hidden className="mt-0.5 size-4 shrink-0" />
              Belum ada foto. Jasa tetap bisa tayang, tapi kartunya di pencarian tampil tanpa gambar.
            </p>
          )}
          {publishable ? (
            <Button icon={ACTION_ICON.tayangkan}
              size="lg"
              disabled={!ready}
              loading={busy}
              aria-describedby={ready ? undefined : rulesId}
              onClick={() => void setStatus("ACTIVE")}
            >
              {busy ? "Menayangkan…" : "Tayangkan"}
            </Button>
          ) : (
            <Button icon={ACTION_ICON.nonaktifkan} size="lg" variant="outline" onClick={() => setConfirmOff(true)}>
              Nonaktifkan
            </Button>
          )}
        </>
      )}

      <div className="border-t border-border pt-3">
        <DeleteListing listing={listing} onSaved={onSaved} />
      </div>

      <AlertDialog open={confirmOff} onOpenChange={(open) => !busy && setConfirmOff(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Nonaktifkan jasa ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Jasa tidak tampil di pencarian dan tidak bisa dipesan. Pesanan yang sudah berjalan tetap dilanjutkan. Kamu bisa
              menayangkannya lagi kapan saja.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Kembali</AlertDialogCancel>
            <Button icon={ACTION_ICON.nonaktifkan} loading={busy} onClick={() => void setStatus("INACTIVE")}>
              {busy ? "Menonaktifkan…" : "Nonaktifkan"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

/** Hapus jasa (soft delete). 409 LISTING_HAS_ACTIVE_ORDERS selama ada pesanan berjalan (D105): dialog tetap terbuka dan menawarkan nonaktifkan. */
function DeleteListing({ listing, onSaved }: { listing: OwnerListing; onSaved: (listing: OwnerListing) => Promise<void> }) {
  const router = useRouter()
  const { release } = useEditorDirty()
  const remove = useDeleteListing(listing.id)
  const [open, setOpen] = useState(false)
  const [failure, setFailure] = useState<{ message: string; activeOrders: boolean } | null>(null)
  const [deactivating, setDeactivating] = useState(false)
  const failureRef = useRef<HTMLDivElement>(null)
  const running = remove.isPending || deactivating

  useEffect(() => {
    if (failure) failureRef.current?.focus()
  }, [failure])

  async function confirm() {
    setFailure(null)
    try {
      await remove.mutateAsync()
      await release()
      toast.success("Jasa dihapus.")
      router.replace("/usaha/jasa")
    } catch (error) {
      const code = error instanceof ApiError ? error.code : null
      setFailure({
        message: code === "LISTING_HAS_ACTIVE_ORDERS" ? getErrorMessage(code) : error instanceof ApiError ? error.message : UNKNOWN_ERROR_MESSAGE,
        activeOrders: code === "LISTING_HAS_ACTIVE_ORDERS",
      })
    }
  }

  async function deactivate() {
    setDeactivating(true)
    try {
      await onSaved(await updateListing(listing.id, { status: "INACTIVE" }))
      toast.success("Jasa dinonaktifkan. Hapus lagi setelah pesanannya selesai.")
      setOpen(false)
      setFailure(null)
    } catch (error) {
      setFailure({ message: error instanceof ApiError ? error.message : UNKNOWN_ERROR_MESSAGE, activeOrders: false })
    } finally {
      setDeactivating(false)
    }
  }

  return (
    <>
      <Button icon={ACTION_ICON.hapus} variant="ghost" className="self-start text-destructive hover:text-destructive" onClick={() => setOpen(true)}>
        Hapus jasa
      </Button>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (running) return
          setOpen(next)
          if (!next) setFailure(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus jasa ini?</AlertDialogTitle>
            <AlertDialogDescription>
              “{listing.title}” hilang dari daftar jasamu dan tidak bisa dikembalikan. Riwayat pesanan lamanya tetap tersimpan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {failure && (
            <FormAlert tone="destructive" ref={failureRef}>
              {failure.message}
              {failure.activeOrders && listing.status === "ACTIVE" && " Nonaktifkan dulu supaya tidak ada pesanan baru."}
            </FormAlert>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={running}>Kembali</AlertDialogCancel>
            {failure?.activeOrders && listing.status === "ACTIVE" ? (
              <Button icon={ACTION_ICON.nonaktifkan} loading={deactivating} disabled={running} onClick={() => void deactivate()}>
                {deactivating ? "Menonaktifkan…" : "Nonaktifkan sekarang"}
              </Button>
            ) : (
              <Button icon={ACTION_ICON.hapus} variant="destructive" loading={remove.isPending} disabled={running} onClick={() => void confirm()}>
                {remove.isPending ? "Menghapus…" : "Hapus"}
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
