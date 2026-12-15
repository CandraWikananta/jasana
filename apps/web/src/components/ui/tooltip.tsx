"use client"

import * as React from "react"
import { Tooltip as TooltipPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"

// Diubah dari bawaan shadcn: tanpa panah, warna popover bertoken, gerak 150 ms yang mati saat
// prefers-reduced-motion. Tooltip hanya pelengkap (usulan D425): tidak muncul di layar sentuh, jadi pemicunya
// wajib tetap punya nama aksesibel sendiri. Keterangan yang harus terbaca memakai Popover (D420).

function Tooltip({ label, children }: { label: string; children: React.ReactElement }) {
  return (
    <TooltipPrimitive.Provider delayDuration={300}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger
          asChild
          // Fokus yang dikembalikan setelah klik mouse tidak memunculkan tooltip, hanya fokus dari keyboard.
          onFocus={(event) => {
            if (!event.currentTarget.matches(":focus-visible")) event.preventDefault()
          }}
        >
          {children}
        </TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            data-slot="tooltip-content"
            sideOffset={6}
            className={cn(
              "z-50 rounded-sm border border-border bg-popover px-3 py-1.5 text-sm text-popover-foreground shadow-md",
              "animate-in fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 motion-reduce:animate-none",
            )}
          >
            {label}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  )
}

export { Tooltip }
