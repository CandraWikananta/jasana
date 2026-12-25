"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useId, useState } from "react"
import { ErrorState } from "@/components/shared/error-state"
import { ModeBadge } from "@/components/shared/mode-badge"
import { StatusBanner } from "@/components/shared/status-banner"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { ApiError } from "@/lib/api-client"
import { getErrorMessage, getSelfWorkerErrorMessage } from "@/lib/error-messages"
import { getCurrentPoint } from "@/lib/geo"
import { qk } from "@/lib/query-keys"
import { setLivePosition, useLocationPermission } from "../live-location"
import { useMyMembership, useSetAvailability } from "../queries"

const CARD = "flex flex-col gap-4 rounded-lg border border-border bg-card p-4"
const TITLE = "Siap terima pesanan sekarang"

/** Galat Geolocation API ke kalimat (PRD Frontend 5.7). Kode 1 = izin ditolak. */
function locationErrorMessage(err: unknown): string {
  const code = (err as { code?: unknown } | null)?.code
  if (code === 1) return "Izin lokasi ditolak, jadi ketersediaan tidak bisa dinyalakan."
  if (code === 2 || code === 3) return "Lokasimu belum terbaca. Coba lagi, sebaiknya di tempat terbuka."
  return "Browser ini tidak bisa membaca lokasi."
}

/**
 * AvailabilityToggle DS 1.3b dan 6.2, perilaku PRD Frontend 5.7. Nilai switch selalu dari server (tanpa
 * optimistic update): menyalakan membaca GPS dulu lalu mengirimnya bersama flag, karena server menolak
 * toggle menyala tanpa koordinat. watchPosition sesudahnya dijalankan WorkerPresence di layout.
 */
export function AvailabilityToggle() {
  const client = useQueryClient()
  const id = useId()
  const membership = useMyMembership()
  const permission = useLocationPermission()
  const save = useSetAvailability()
  const [step, setStep] = useState<"idle" | "locating" | "saving">("idle")
  const [error, setError] = useState<string | null>(null)

  if (membership.isPending) {
    return (
      <div className={CARD} aria-busy="true" aria-label="Memuat ketersediaan">
        <div className="flex items-center gap-4">
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-5 w-40" />
          </div>
          <Skeleton className="h-6 w-11 rounded-full" />
        </div>
      </div>
    )
  }
  if (!membership.data) {
    const code = membership.error instanceof ApiError ? membership.error.code : null
    return <ErrorState message={getErrorMessage(code)} onRetry={() => void membership.refetch()} />
  }

  const m = membership.data
  if (!m.accepts_assignments) {
    return (
      <div className={CARD}>
        <div className="flex flex-col gap-1">
          <p className="text-base font-semibold">{TITLE}</p>
          <p className="text-sm text-muted-foreground">
            Pemilik usaha belum mengaktifkan penugasan untukmu. Kamu tetap bisa melihat tugas yang sudah ada.
          </p>
        </div>
      </div>
    )
  }

  const on = m.is_available
  const busy = step !== "idle"
  const denied = permission === "denied" || permission === "unsupported"

  async function change(next: boolean) {
    setError(null)
    try {
      if (!next) {
        setStep("saving")
        await save.mutateAsync({ is_available: false })
        return
      }
      setStep("locating")
      let at
      try {
        at = await getCurrentPoint()
      } catch (err) {
        setError(locationErrorMessage(err))
        return
      }
      setStep("saving")
      await save.mutateAsync({ is_available: true, at })
      setLivePosition(at)
    } catch (err) {
      const code = err instanceof ApiError ? err.code : null
      // Penugasan dimatikan pemilik atau keanggotaan berakhir sejak halaman dibuka: baca ulang keadaannya.
      void client.invalidateQueries({ queryKey: qk.worker.me })
      if (err instanceof ApiError && err.status === 403) void client.invalidateQueries({ queryKey: qk.me })
      setError(getSelfWorkerErrorMessage(code))
    } finally {
      setStep("idle")
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className={CARD} aria-busy={busy}>
        <div className="flex items-center gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Label htmlFor={id} className="text-base leading-6 font-semibold">
              {TITLE}
            </Label>
            {busy ? (
              <p className="text-sm text-muted-foreground" role="status">
                {step === "locating" ? "Membaca lokasimu…" : "Menyimpan…"}
              </p>
            ) : on ? (
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
                <ModeBadge mode="AVAILABLE_NOW" />
                Lokasi aktif
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">Mati. Nyalakan supaya tawaran mode Sekarang bisa masuk.</p>
            )}
          </div>
          {/* Ruang untuk area sentuh 48 px milik Switch. */}
          <div className="flex min-h-12 min-w-12 items-center justify-center">
            <Switch
              id={id}
              checked={on}
              disabled={busy || (!on && denied)}
              onCheckedChange={(next) => void change(next)}
              aria-describedby={error ? `${id}-galat` : undefined}
            />
          </div>
        </div>
        {!on && !busy && !denied && permission !== "granted" && (
          <p className="text-sm text-muted-foreground">
            Saat dinyalakan, browser meminta izin lokasi. Lokasimu dipakai untuk mencocokkan tawaran terdekat dan tidak ditampilkan ke
            pelanggan sebelum kamu berangkat.
          </p>
        )}
        {error && (
          <p id={`${id}-galat`} role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
      </div>

      {denied && (
        <StatusBanner tone="warning" title={permission === "unsupported" ? "Browser tidak mendukung lokasi" : on ? "Izin lokasi dicabut" : "Izin lokasi ditolak"}>
          <p>
            {permission === "unsupported"
              ? "Buka Jasana di browser lain yang bisa membaca lokasi, misalnya Chrome atau Safari terbaru."
              : on
                ? "Lokasimu tidak lagi diperbarui. Izinkan lagi lokasi di pengaturan situs browser, atau matikan ketersediaan."
                : "Ketersediaan butuh lokasimu. Buka pengaturan situs di browser (ikon di samping alamat), izinkan Lokasi, lalu muat ulang halaman ini."}
          </p>
        </StatusBanner>
      )}
    </div>
  )
}
