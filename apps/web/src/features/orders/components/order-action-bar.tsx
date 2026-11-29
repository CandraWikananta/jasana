"use client"

import { useEffect, useId, useRef, useState } from "react"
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
import { cn } from "@/lib/utils"
import type { OrderAction, OrderActionId } from "../order-actions"

/** Hasil satu aksi: pesan untuk ditampilkan di dialog (dialog tetap terbuka), atau selesai. */
export type RunAction = (action: OrderAction) => Promise<string | void>

const BUTTON_VARIANT: Record<OrderAction["variant"], "primary" | "secondary" | "outline" | "now"> = {
  primary: "primary",
  now: "now",
  secondary: "outline",
  // Aksi berbahaya di bar memakai outline; merahnya untuk tombol konfirmasi di dialog (DS 10, usulan D282).
  destructive: "outline",
}

/**
 * OrderActionBar DS 6.2: hanya merender hasil getOrderActions() (aturan web 3), tanpa logika status.
 * Di bawah lg menempel di bawah layar (di atas navigasi bawah HP); mulai lg mengalir di kolom kanan.
 * Jarak bawah, toast, dan scroll-padding mengikuti `data-order-action-bar` di globals.css (usulan D282).
 */
export function OrderActionBar({ actions, onRun }: { actions: OrderAction[]; onRun: RunAction }) {
  const [running, setRunning] = useState<OrderActionId | null>(null)
  const [confirming, setConfirming] = useState<OrderAction | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const failureRef = useRef<HTMLDivElement>(null)
  const noteId = useId()

  useEffect(() => {
    if (failure) failureRef.current?.focus()
  }, [failure])

  if (actions.length === 0) return null
  const reasons = [...new Set(actions.flatMap((a) => (a.disabledReason ? [a.disabledReason] : [])))]

  async function run(action: OrderAction) {
    setFailure(null)
    setRunning(action.id)
    try {
      const message = await onRun(action)
      if (message) setFailure(message)
      else setConfirming(null)
    } finally {
      setRunning(null)
    }
  }

  return (
    <>
      <div
        // Tinggi bar tetap per jumlah baris alasan, supaya ruang bawah, toast, dan scroll-padding bisa dihitung di CSS.
        data-order-action-bar={reasons.length === 0 ? "" : reasons.length === 1 ? "note" : "note2"}
        className="order-action-bar fixed inset-x-0 z-30 border-t border-border bg-card px-safe shadow-sm lg:static lg:border-0 lg:bg-transparent lg:px-0 lg:shadow-none"
      >
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-3 md:px-6 lg:max-w-none lg:p-0">
          {reasons.length > 0 && (
            <p id={noteId} className="line-clamp-2 text-xs font-medium text-muted-foreground lg:line-clamp-none">
              {reasons.join(". ")}
            </p>
          )}
          <div className="flex gap-2 lg:flex-col">
            {actions.map((action) => (
              <Button
                key={action.id}
                variant={BUTTON_VARIANT[action.variant]}
                className="min-w-0 flex-1 lg:w-full lg:flex-none"
                disabled={!action.enabled || (running !== null && running !== action.id)}
                loading={running === action.id && !action.needsConfirm}
                aria-describedby={action.disabledReason ? noteId : undefined}
                onClick={() => (action.needsConfirm ? setConfirming(action) : void run(action))}
              >
                <span className="truncate">{running === action.id && !action.needsConfirm ? action.pendingLabel : action.label}</span>
              </Button>
            ))}
          </div>
        </div>
      </div>

      <AlertDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (running) return
          if (!open) {
            setConfirming(null)
            setFailure(null)
          }
        }}
      >
        {confirming && (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{confirming.label}?</AlertDialogTitle>
              <AlertDialogDescription>{confirming.confirmText}</AlertDialogDescription>
            </AlertDialogHeader>
            {failure && (
              <FormAlert tone="destructive" ref={failureRef}>
                {failure}
              </FormAlert>
            )}
            <AlertDialogFooter>
              {/* "Kembali", bukan "Batal": tombol batal di sebelah "Batalkan pesanan" membingungkan. */}
              <AlertDialogCancel disabled={running !== null}>Kembali</AlertDialogCancel>
              <Button
                variant={confirming.variant === "destructive" ? "destructive" : "primary"}
                loading={running === confirming.id}
                onClick={() => void run(confirming)}
              >
                {running === confirming.id ? confirming.pendingLabel : confirming.label}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </>
  )
}

/** Ruang setinggi bar di akhir halaman, supaya isi terakhir tidak tertutup bar di bawah lg. */
export function OrderActionBarSpacer({ className }: { className?: string }) {
  return <div aria-hidden className={cn("order-action-bar-spacer lg:hidden", className)} />
}
