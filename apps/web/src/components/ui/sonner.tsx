"use client"

import { CircleCheck, CircleX, Info } from "lucide-react"
import { useSyncExternalStore } from "react"
import { Toaster as Sonner } from "sonner"
import { toastPlacement, TOAST_DESKTOP, TOAST_TOP_NARROW, TOAST_TOP_SELECTOR } from "./toast-placement"

// Diubah dari bawaan shadcn: tanpa next-themes (tidak ada mode gelap, FE13) dan tanpa gaya bawaan
// sonner, supaya warna, radius, dan huruf dari token. Mulai md di kanan atas, di bawah header (usulan D428), dan
// bergeser ke kiri panel Asisten yang terbuka. Di HP selebar layar di bawah (DS 6.1), di atas navigasi bawah dan
// tombol Asisten lewat --toast-offset-bottom (globals.css, usulan D272). Selama dialog atau sheet bertanda data-toast-top terbuka
// di HP, toast pindah ke atas tengah supaya tidak menutupi tombol di bagian bawahnya (usulan D393).
const OFFSET = {
  top: "var(--toast-offset-top)",
  bottom: "var(--toast-offset-bottom)",
  right: "var(--toast-offset-right)",
}

function subscribe(onChange: () => void) {
  // Radix memasang dialog lewat portal di body dan menandai terbuka atau tertutup lewat data-state.
  const observer = new MutationObserver(onChange)
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-state"] })
  const widths = [TOAST_TOP_NARROW, TOAST_DESKTOP].map((query) => window.matchMedia(query))
  widths.forEach((width) => width.addEventListener("change", onChange))
  return () => {
    observer.disconnect()
    widths.forEach((width) => width.removeEventListener("change", onChange))
  }
}

const currentPlacement = () =>
  toastPlacement({
    desktop: window.matchMedia(TOAST_DESKTOP).matches,
    narrowModal: window.matchMedia(TOAST_TOP_NARROW).matches && document.querySelector(TOAST_TOP_SELECTOR) !== null,
  })

function Toaster() {
  const position = useSyncExternalStore(subscribe, currentPlacement, () => "bottom-right" as const)
  return (
    <Sonner
      position={position}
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
