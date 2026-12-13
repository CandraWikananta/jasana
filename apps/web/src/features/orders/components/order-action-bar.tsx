"use client"

import { Ellipsis } from "lucide-react"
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
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { FormAlert } from "@/features/auth/components/form-alert"
import { cn } from "@/lib/utils"
import { ORDER_ACTION_ICON } from "../order-action-icons"
import { splitBarActions, type OrderAction, type OrderActionId } from "../order-actions"

/** Hasil satu aksi: pesan untuk ditampilkan di dialog (dialog tetap terbuka), atau selesai. */
export type RunAction = (action: OrderAction) => Promise<string | void>

export const BUTTON_VARIANT: Record<OrderAction["variant"], "primary" | "secondary" | "outline" | "now"> = {
  primary: "primary",
  now: "now",
  secondary: "outline",
  // Aksi berbahaya di bar memakai outline; merahnya untuk tombol konfirmasi di dialog (DS 10, usulan D282).
  destructive: "outline",
}

/**
 * Menjalankan aksi hasil getOrderActions: aksi `needsConfirm` lewat AlertDialog (Matriks 3.4), sisanya
 * langsung. Dipakai OrderActionBar dan OfferCard, jadi perilaku konfirmasi dan galatnya satu.
 */
export function useActionRunner(onRun: RunAction) {
  const [running, setRunning] = useState<OrderActionId | null>(null)
  const [confirming, setConfirming] = useState<OrderAction | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const failureRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (failure) failureRef.current?.focus()
  }, [failure])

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

  function press(action: OrderAction) {
    if (action.needsConfirm) setConfirming(action)
    else void run(action)
  }

  const confirmDialog = (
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
              icon={ORDER_ACTION_ICON[confirming.id]}
              loading={running === confirming.id}
              onClick={() => void run(confirming)}
            >
              {running === confirming.id ? confirming.pendingLabel : confirming.label}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  )

  return { running, press, confirmDialog }
}

/**
 * OrderActionBar DS 6.2: hanya merender hasil getOrderActions() (aturan web 3), tanpa logika status.
 * Di bawah lg menempel di bawah layar (di atas navigasi bawah HP); mulai lg mengalir di kolom kanan.
 * Jarak bawah, toast, dan scroll-padding mengikuti `data-order-action-bar` di globals.css (usulan D282).
 */
export function OrderActionBar({ actions, onRun, size = "md" }: { actions: OrderAction[]; onRun: RunAction; size?: "md" | "lg" }) {
  const { running, press, confirmDialog } = useActionRunner(onRun)
  // Usulan D306: sheet "Aksi lainnya" di bawah lg. State di sini, jadi ikut dibuang ResetOnLeave pembungkus halaman.
  const [moreOpen, setMoreOpen] = useState(false)
  const noteId = useId()

  if (actions.length === 0) return null
  const reasons = [...new Set(actions.flatMap((a) => (a.disabledReason ? [a.disabledReason] : [])))]
  const { inline, more, moreDanger } = splitBarActions(actions)
  const hasMore = more.length + moreDanger.length > 0

  const button = (action: OrderAction, className: string) => (
    <Button
      key={action.id}
      variant={BUTTON_VARIANT[action.variant]}
      size={size}
      className={className}
      icon={ORDER_ACTION_ICON[action.id]}
      disabled={!action.enabled || (running !== null && running !== action.id)}
      loading={running === action.id && !action.needsConfirm}
      aria-describedby={action.disabledReason ? noteId : undefined}
      onClick={() => press(action)}
    >
      <span className="truncate">{running === action.id && !action.needsConfirm ? action.pendingLabel : action.label}</span>
    </Button>
  )

  // Sheet ditutup dulu, baru aksinya jalan: dialog konfirmasi tidak bertumpuk di atas sheet.
  const sheetButton = (action: OrderAction) => (
    <Button
      key={action.id}
      variant={BUTTON_VARIANT[action.variant]}
      size={size}
      className="w-full"
      icon={ORDER_ACTION_ICON[action.id]}
      disabled={!action.enabled || running !== null}
      aria-describedby={action.disabledReason ? noteId : undefined}
      onClick={() => {
        setMoreOpen(false)
        press(action)
      }}
    >
      {action.label}
    </Button>
  )

  return (
    <>
      <div
        // Tinggi bar tetap per jumlah baris alasan, supaya ruang bawah, toast, dan scroll-padding bisa dihitung di CSS.
        data-order-action-bar={reasons.length === 0 ? "" : reasons.length === 1 ? "note" : "note2"}
        data-order-action-bar-size={size}
        className="order-action-bar fixed inset-x-0 z-30 border-t border-border bg-card px-safe shadow-sm lg:static lg:border-0 lg:bg-transparent lg:px-0 lg:shadow-none"
      >
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-3 md:px-6 lg:max-w-none lg:p-0">
          {reasons.length > 0 && (
            <p id={noteId} className="line-clamp-2 text-xs font-medium text-muted-foreground lg:line-clamp-none">
              {reasons.join(". ")}
            </p>
          )}
          {/* Di bawah lg: paling banyak dua slot (usulan D306). Mulai lg: semua bertumpuk di aside (D282). */}
          <div className="flex gap-2 lg:hidden">
            {inline.map((action) => button(action, "min-w-0 flex-1"))}
            {hasMore && (
              <Button variant="outline" size={size} className="shrink-0" disabled={running !== null} onClick={() => setMoreOpen(true)}>
                <Ellipsis aria-hidden />
                Lainnya
              </Button>
            )}
          </div>
          <div className="hidden flex-col gap-2 lg:flex">{actions.map((action) => button(action, "w-full"))}</div>
        </div>
      </div>

      <Sheet open={moreOpen && hasMore} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="px-safe pb-safe lg:hidden">
          <SheetHeader className="pr-14">
            <SheetTitle>Aksi lainnya</SheetTitle>
            <SheetDescription className="sr-only">Aksi pesanan yang tidak muat di bar bawah.</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-2 px-4 pb-4">
            {more.map((action) => sheetButton(action))}
            {moreDanger.length > 0 && (
              <div className={cn("flex flex-col gap-2", more.length > 0 && "mt-2 border-t border-border pt-4")}>
                {moreDanger.map((action) => sheetButton(action))}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {confirmDialog}
    </>
  )
}

/** Ruang setinggi bar di akhir halaman, supaya isi terakhir tidak tertutup bar di bawah lg. */
export function OrderActionBarSpacer({ className }: { className?: string }) {
  return <div aria-hidden className={cn("order-action-bar-spacer lg:hidden", className)} />
}
