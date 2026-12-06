"use client"

import { useRouter } from "next/navigation"
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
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
import { SECTION_LABEL, type EditorSection } from "./publish-rules"

// Peringatan perubahan belum disimpan, KHUSUS editor jasa (usulan D362), tidak dipasang global. Dua lapis:
// `beforeunload` untuk muat ulang dan tutup tab, lalu cegatan klik tautan internal (sidebar, tautan kembali)
// yang membuka dialog. Tombol Back browser tidak tercegat (H221). Isi formulir tetap dibuang saat halaman
// ditinggal (ResetOnLeave, D263, D284).

interface DirtyContext {
  dirty: EditorSection[]
  report: (section: EditorSection, dirty: boolean) => void
  /** Dipanggil sebelum navigasi yang disengaja (jasa baru tersimpan, jasa dihapus). */
  release: () => void
}

const Ctx = createContext<DirtyContext | null>(null)

export function useEditorDirty(): DirtyContext {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error("useEditorDirty di luar UnsavedGuard")
  return ctx
}

/** Laporkan status belum-disimpan satu bagian. Bagian yang dilepas otomatis dianggap bersih. */
export function useReportDirty(section: EditorSection, dirty: boolean) {
  const { report } = useEditorDirty()
  useEffect(() => {
    report(section, dirty)
    return () => report(section, false)
  }, [report, section, dirty])
}

const ORDER: EditorSection[] = ["info", "pilihan", "foto", "faq", "pekerja"]

/** Klik yang TIDAK boleh dicegat: tab baru, unduh, klik tengah, tombol pengubah, dan tautan ke halaman ini sendiri. */
export function interceptableHref(event: MouseEvent): string | null {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return null
  const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null
  if (!(anchor instanceof HTMLAnchorElement)) return null
  const target = anchor.getAttribute("target")
  if ((target && target !== "_self") || anchor.hasAttribute("download")) return null
  const url = new URL(anchor.href, window.location.href)
  if (url.origin !== window.location.origin) return null
  // Tautan bagian di halaman yang sama (daftar syarat tayang) tidak meninggalkan halaman.
  if (url.pathname === window.location.pathname && url.search === window.location.search) return null
  return `${url.pathname}${url.search}${url.hash}`
}

export function UnsavedGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [dirtyMap, setDirtyMap] = useState<Partial<Record<EditorSection, boolean>>>({})
  const [released, setReleased] = useState(false)
  const [pending, setPending] = useState<string | null>(null)

  const report = useCallback((section: EditorSection, dirty: boolean) => {
    setDirtyMap((map) => (Boolean(map[section]) === dirty ? map : { ...map, [section]: dirty }))
  }, [])
  const release = useCallback(() => setReleased(true), [])
  const dirty = useMemo(() => ORDER.filter((s) => dirtyMap[s]), [dirtyMap])
  const guarding = dirty.length > 0 && !released

  useEffect(() => {
    if (!guarding) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    // Fase capture di document berjalan sebelum listener React di root, jadi Link Next tidak sempat menavigasi.
    const onClick = (event: MouseEvent) => {
      const href = interceptableHref(event)
      if (!href) return
      event.preventDefault()
      event.stopPropagation()
      setPending(href)
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    document.addEventListener("click", onClick, true)
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload)
      document.removeEventListener("click", onClick, true)
    }
  }, [guarding])

  const value = useMemo(() => ({ dirty, report, release }), [dirty, report, release])

  return (
    <Ctx.Provider value={value}>
      {children}
      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tinggalkan halaman ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Perubahan di {dirty.map((s) => SECTION_LABEL[s]).join(", ")} belum disimpan dan akan hilang.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Tetap di sini</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={() => {
                const href = pending
                setPending(null)
                setReleased(true)
                if (href) router.push(href)
              }}
            >
              Tinggalkan
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Ctx.Provider>
  )
}
