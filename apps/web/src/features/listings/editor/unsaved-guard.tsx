"use client"

import { useRouter } from "next/navigation"
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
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
// yang membuka dialog. Tombol Back browser dicegat lewat satu entri riwayat sentinel (usulan D390, H221). Isi
// formulir tetap dibuang saat halaman ditinggal (ResetOnLeave, D263, D284).

interface DirtyContext {
  dirty: EditorSection[]
  report: (section: EditorSection, dirty: boolean) => void
  /**
   * Dipanggil dan DITUNGGU sebelum navigasi yang disengaja (jasa baru tersimpan, jasa dihapus): melepas entri
   * sentinel dulu, supaya riwayat tidak menyisakan langkah Back yang kembali ke editor.
   */
  release: () => Promise<void>
  /** Dipakai useRegisterSave. Mengembalikan pelepas pendaftaran. */
  registerSave: (section: EditorSection, save: SectionSave) => () => void
  /**
   * "Simpan dan lanjut" (R5, usulan D437): simpan bagian-bagian itu berurutan lewat fungsi simpan miliknya sendiri,
   * berhenti di yang pertama gagal. true kalau semuanya tersimpan.
   */
  saveSections: (sections: readonly EditorSection[]) => Promise<boolean>
}

/** Menjalankan simpan satu bagian seperti tombol Simpan-nya; true kalau tersimpan atau memang tidak ada yang perlu disimpan. */
export type SectionSave = () => Promise<boolean>

const Ctx = createContext<DirtyContext | null>(null)

export function useEditorDirty(): DirtyContext {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error("useEditorDirty di luar UnsavedGuard")
  return ctx
}

/**
 * Daftarkan fungsi simpan satu bagian untuk "Simpan dan lanjut". Fungsi terbaru selalu dipakai (lewat ref), jadi
 * pendaftaran tidak berulang setiap render.
 */
export function useRegisterSave(section: EditorSection, save: SectionSave) {
  const { registerSave } = useEditorDirty()
  const latest = useRef(save)
  useEffect(() => {
    latest.current = save
  })
  useEffect(() => registerSave(section, () => latest.current()), [registerSave, section])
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

/** Tujuan dialog untuk tombol Back browser, dibedakan dari href tautan. */
const BACK = Symbol("back")
type PendingLeave = string | typeof BACK

/**
 * Penanda entri riwayat halaman editor di bawah sentinel. popstate juga datang dari tautan bagian (#…) di halaman
 * yang sama; hanya popstate yang mendarat di entri bertanda ini yang berarti Back melewati sentinel.
 */
const GUARD_KEY = "__jasanaUnsavedGuard"
const isGuardBase = (state: unknown) => typeof state === "object" && state !== null && (state as Record<string, unknown>)[GUARD_KEY] === "base"

/** Cadangan kalau popstate dari history.back() tidak datang. */
const POP_TIMEOUT_MS = 600

export function UnsavedGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [dirtyMap, setDirtyMap] = useState<Partial<Record<EditorSection, boolean>>>({})
  const [released, setReleased] = useState(false)
  const [pending, setPending] = useState<PendingLeave | null>(null)
  // Usulan D390: selama ada perubahan, satu entri riwayat ber-URL sama dipasang di atas halaman ini. Back pertama
  // hanya melepas entri itu (App Router memulihkan halaman yang sama), lalu dialog dibuka.
  const sentinel = useRef(false)
  const popWaiter = useRef<(() => void) | null>(null)
  const leaving = useRef(false)

  const report = useCallback((section: EditorSection, dirty: boolean) => {
    setDirtyMap((map) => (Boolean(map[section]) === dirty ? map : { ...map, [section]: dirty }))
  }, [])

  const saves = useRef(new Map<EditorSection, SectionSave>())
  const registerSave = useCallback((section: EditorSection, save: SectionSave) => {
    saves.current.set(section, save)
    return () => {
      if (saves.current.get(section) === save) saves.current.delete(section)
    }
  }, [])
  const saveSections = useCallback(async (sections: readonly EditorSection[]) => {
    for (const section of sections) {
      const save = saves.current.get(section)
      if (!save || !(await save())) return false
    }
    return true
  }, [])

  const pushSentinel = useCallback(() => {
    if (sentinel.current) return
    // state disalin: App Router menyimpan pohon rutenya di history.state. Entri sekarang diberi penanda dulu.
    const state: unknown = window.history.state
    const base = typeof state === "object" && state !== null ? state : {}
    window.history.replaceState({ ...base, [GUARD_KEY]: "base" }, "", window.location.href)
    window.history.pushState({ ...base, [GUARD_KEY]: "sentinel" }, "", window.location.href)
    sentinel.current = true
  }, [])

  const popSentinel = useCallback(
    () =>
      new Promise<void>((resolve) => {
        if (!sentinel.current) return resolve()
        sentinel.current = false
        const timer = window.setTimeout(() => {
          popWaiter.current = null
          resolve()
        }, POP_TIMEOUT_MS)
        popWaiter.current = () => {
          window.clearTimeout(timer)
          resolve()
        }
        window.history.back()
      }),
    [],
  )

  const release = useCallback(async () => {
    leaving.current = true
    setReleased(true)
    await popSentinel()
  }, [popSentinel])
  const dirty = useMemo(() => ORDER.filter((s) => dirtyMap[s]), [dirtyMap])
  const guarding = dirty.length > 0 && !released

  // Sepanjang umur editor: popstate milik popSentinel diteruskan ke penunggunya; popstate lain saat sentinel
  // terpasang berarti pengguna menekan Back.
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const waiter = popWaiter.current
      if (waiter) {
        popWaiter.current = null
        waiter()
        return
      }
      if (!sentinel.current || !isGuardBase(event.state)) return
      sentinel.current = false
      setPending(BACK)
    }
    window.addEventListener("popstate", onPopState)
    return () => window.removeEventListener("popstate", onPopState)
  }, [])

  // Sentinel dipasang saat mulai ada perubahan dan dilepas saat semuanya tersimpan, supaya setelah menyimpan
  // satu Back langsung keluar. Saat release, pelepasan diurus release sendiri.
  useEffect(() => {
    if (guarding) pushSentinel()
    else if (!released && dirty.length === 0) void popSentinel()
  }, [guarding, released, dirty.length, pushSentinel, popSentinel])

  useEffect(() => {
    if (!guarding) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (leaving.current) return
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

  const value = useMemo(() => ({ dirty, report, release, registerSave, saveSections }), [dirty, report, release, registerSave, saveSections])

  return (
    <Ctx.Provider value={value}>
      {children}
      <AlertDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (open) return
          // Tetap di sini setelah Back: sentinel dipasang lagi, supaya Back berikutnya juga dicegat.
          if (pending === BACK) pushSentinel()
          setPending(null)
        }}
      >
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
              onClick={async () => {
                const target = pending
                setPending(null)
                leaving.current = true
                setReleased(true)
                if (target === BACK) {
                  // Sentinel sudah terlepas oleh Back tadi; satu langkah lagi ke halaman sebelumnya.
                  window.history.back()
                } else if (target) {
                  await popSentinel()
                  router.push(target)
                }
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
