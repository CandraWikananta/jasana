"use client"

import { CircleCheck, CircleX, Info } from "lucide-react"
import { useSyncExternalStore } from "react"
import { Toaster as Sonner } from "sonner"
import { toastPlacement, TOAST_TOP_NARROW, TOAST_TOP_SELECTOR } from "./toast-placement"

// Diubah dari bawaan shadcn: tanpa next-themes (tidak ada mode gelap, FE13) dan tanpa gaya bawaan
// sonner, supaya warna, radius, dan huruf dari token. Kanan bawah di desktop; di HP selebar layar di
// bawah (DS 6.1), di atas navigasi bawah lewat --toast-offset-bottom. Keduanya bergeser saat tombol atau
// panel Asisten tampil (globals.css, usulan D272). Selama dialog atau sheet bertanda data-toast-top terbuka
// di HP, toast pindah ke atas tengah supaya tidak menutupi tombol di bagian bawahnya (usulan D393).
const OFFSET = {
  top: "calc(1rem + env(safe-area-inset-top))",
  bottom: "var(--toast-offset-bottom)",
  right: "var(--toast-offset-right)",
}

function subscribe(onChange: () => void) {
  // Radix memasang dialog lewat portal di body dan menandai terbuka atau tertutup lewat data-state.
  const observer = new MutationObserver(onChange)
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-state"] })
  const narrow = window.matchMedia(TOAST_TOP_NARROW)
  narrow.addEventListener("change", onChange)
  return () => {
    observer.disconnect()
    narrow.removeEventListener("change", onChange)
  }
}

const modalOnNarrow = () => window.matchMedia(TOAST_TOP_NARROW).matches && document.querySelector(TOAST_TOP_SELECTOR) !== null

function Toaster() {
  const covered = useSyncExternalStore(subscribe, modalOnNarrow, () => false)
  return (
    <Sonner
      position={toastPlacement(covered)}
      offset={OFFSET}
      mobileOffset={OFFSET}
      containerAriaLabel="Pemberitahuan"
      icons={{
        success: <CircleCheck aria-hidden className="size-5 text-success" />,
        error: <CircleX aria-hidden className="size-5 text-destructive" />,
        info: <Info aria-hidden className="size-5 text-info" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          // "!" karena CSS sonner tidak berlapis, sehingga cincin fokusnya yang samar mengalahkan token.
          toast:
            "focus-visible:ring-2! focus-visible:ring-ring focus-visible:ring-offset-2! flex w-full items-center gap-3 rounded-lg border border-border bg-popover p-4 font-sans text-sm font-medium text-popover-foreground shadow-lg",
          icon: "shrink-0",
          // Toast berisi rincian (galat lokasi check-in, usulan D407): judul lalu kalimat rincian di bawahnya.
          content: "flex min-w-0 flex-col gap-1",
          description: "text-sm font-normal text-muted-foreground",
        },
      }}
    />
  )
}

export { Toaster }
