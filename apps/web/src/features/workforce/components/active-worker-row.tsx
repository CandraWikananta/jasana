"use client"

import { useId, useState } from "react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { DecisionDialog, type PendingDecision } from "@/features/admin/components/admin-shared"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-error"
import { getWorkforceErrorMessage, UNKNOWN_ERROR_MESSAGE } from "@/lib/error-messages"
import type { ProviderWorker } from "@/types/api/provider"
import { otherAssignableCount, strandedListingTitles } from "../logic"
import { useRemoveWorker, useSetWorkerAssignments } from "../queries"
import type { ChecklistListing } from "./listing-checklist"

/**
 * Satu pekerja aktif (PRD Frontend 5.10 tab Aktif). Switch "Bisa ditugaskan" tidak optimistic: terkunci selama
 * request berjalan, posisinya selalu dari data server, dan penolakan server (H27) tampil di baris ini.
 */
export function ActiveWorkerRow({
  worker,
  active,
  ownListings,
  onMap,
}: {
  worker: ProviderWorker
  active: readonly ProviderWorker[]
  ownListings: readonly ChecklistListing[]
  onMap: () => void
}) {
  const id = useId()
  const assignments = useSetWorkerAssignments()
  const remove = useRemoveWorker()
  const [error, setError] = useState<string | null>(null)
  const [decision, setDecision] = useState<PendingDecision | null>(null)
  const lastAssignable = worker.accepts_assignments && otherAssignableCount(active, worker.id) === 0

  async function toggle(next: boolean) {
    setError(null)
    try {
      await assignments.mutateAsync({ id: worker.id, accepts: next })
      toast.success(next ? `${worker.display_name} bisa ditugaskan lagi.` : `${worker.display_name} tidak menerima penugasan.`)
    } catch (err) {
      setError(err instanceof ApiError ? getWorkforceErrorMessage(err.code, "assignments") : UNKNOWN_ERROR_MESSAGE)
    }
  }

  function askRemove() {
    setError(null)
    setDecision({
      title: `Keluarkan ${worker.display_name}?`,
      description: (
        <p>
          {worker.display_name} tidak lagi jadi pekerja usahamu dan tidak bisa ditugaskan. Riwayat pesanan yang pernah dikerjakannya tetap tercatat.
        </p>
      ),
      confirmLabel: "Keluarkan",
      pendingLabel: "Mengeluarkan…",
      destructive: true,
      errorMessage: (err) => {
        if (!(err instanceof ApiError)) return UNKNOWN_ERROR_MESSAGE
        const titles = strandedListingTitles(err, ownListings)
        const base = getWorkforceErrorMessage(err.code, "remove")
        return titles.length > 0 ? `${base} Jasa: ${titles.join(", ")}.` : base
      },
      run: async () => {
        await remove.mutateAsync(worker.id)
        toast.success(`${worker.display_name} sudah dikeluarkan.`)
      },
    })
  }

  const busy = assignments.isPending
  const titles = worker.listings.map((l) => l.title)

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold break-words">{worker.display_name}</p>
          {worker.is_owner && <Badge tone="outline">Pemilik</Badge>}
        </div>
        <p className="text-sm text-muted-foreground break-words">
          {titles.length > 0 ? titles.join(", ") : "Belum dipetakan ke jasa"}
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <Label htmlFor={id} className="text-sm font-semibold">
              Bisa ditugaskan
            </Label>
            <p id={`${id}-hint`} className="text-sm text-muted-foreground">
              {busy
                ? "Menyimpan…"
                : worker.accepts_assignments
                  ? lastAssignable
                    ? "Satu-satunya pekerja yang bisa ditugaskan, jadi belum bisa dimatikan."
                    : "Kalau dimatikan, status siap terima pesanannya ikut mati."
                  : "Tidak menerima penugasan pesanan."}
            </p>
          </div>
          {/* Ruang untuk area sentuh 48 px milik Switch. */}
          <div className="flex min-h-12 min-w-12 items-center justify-center">
            <Switch
              id={id}
              checked={worker.accepts_assignments}
              disabled={busy}
              onCheckedChange={(next) => void toggle(next)}
              aria-describedby={[`${id}-hint`, error ? `${id}-error` : null].filter(Boolean).join(" ")}
            />
          </div>
        </div>
        {error && (
          <p id={`${id}-error`} role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button icon={ACTION_ICON.aturJasa} variant="outline" onClick={onMap}>
          Atur jasa<span className="sr-only"> {worker.display_name}</span>
        </Button>
        {!worker.is_owner && (
          <Button icon={ACTION_ICON.keluarkan} variant="ghost" className="text-destructive hover:text-destructive" onClick={askRemove}>
            Keluarkan<span className="sr-only"> {worker.display_name}</span>
          </Button>
        )}
      </div>

      <DecisionDialog decision={decision} onClose={() => setDecision(null)} />
    </div>
  )
}
