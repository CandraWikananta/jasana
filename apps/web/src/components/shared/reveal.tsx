"use client"

import { useCallback } from "react"
import { cn } from "@/lib/utils"

// Usulan D406: muncul saat di-scroll, khusus halaman publik (pencarian, detail jasa, profil penyedia, dan sejak R2
// bagian jasa per kategori di beranda, usulan D412).
// Hanya elemen yang masih di bawah layar saat dipasang yang disembunyikan, jadi isi SSR dan isi di atas
// lipatan tidak pernah berkedip. Penanda lewat data-reveal di DOM (bukan state React): tidak ada render
// ulang, tidak ada hydration mismatch, dan lint React 19 soal setState di efek tidak terlanggar.
// Animasinya dari tw-animate-css (fade dan geser 8 px, 200 ms ease-out, DS 12), sekali per elemen.

const STAGGER_MS = 40
const MAX_STAGGER = 4

/** Ditunda (disembunyikan dulu) hanya kalau elemen seluruhnya di bawah layar dan gerak tidak dikurangi. */
export function shouldDeferReveal(top: number, viewportHeight: number, reducedMotion: boolean): boolean {
  return !reducedMotion && top >= viewportHeight
}

let observer: IntersectionObserver | null = null

function sharedObserver(): IntersectionObserver {
  observer ??= new IntersectionObserver(
    (entries) => {
      let shown = 0
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const el = entry.target as HTMLElement
        // Elemen yang masuk bersamaan (satu baris kartu) berurutan 40 ms, paling lama 160 ms.
        el.style.setProperty("--tw-animation-delay", `${Math.min(shown, MAX_STAGGER) * STAGGER_MS}ms`)
        el.style.setProperty("--tw-animation-fill-mode", "backwards")
        el.dataset.reveal = "shown"
        observer?.unobserve(el)
        shown++
      }
    },
    { rootMargin: "0px 0px -8% 0px" },
  )
  return observer
}

const REVEAL_CLASS =
  "data-[reveal=hidden]:opacity-0 data-[reveal=shown]:animate-in data-[reveal=shown]:fade-in data-[reveal=shown]:slide-in-from-bottom-2 data-[reveal=shown]:duration-200 data-[reveal=shown]:ease-out motion-reduce:animate-none motion-reduce:opacity-100"

export function Reveal({ className, children, ...props }: React.ComponentProps<"div">) {
  const ref = useCallback((el: HTMLDivElement | null) => {
    if (!el || typeof IntersectionObserver === "undefined") return
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (!shouldDeferReveal(el.getBoundingClientRect().top, window.innerHeight, reduced)) return
    el.dataset.reveal = "hidden"
    const obs = sharedObserver()
    obs.observe(el)
    return () => obs.unobserve(el)
  }, [])

  return (
    <div ref={ref} className={cn(REVEAL_CLASS, className)} {...props}>
      {children}
    </div>
  )
}
