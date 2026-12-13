"use client"

import * as React from "react"
import * as RechartsPrimitive from "recharts"
import { cn } from "@/lib/utils"

// Diubah dari bawaan shadcn chart (usulan D415, D416):
// - Warna seri tidak lagi disuntik lewat <style dangerouslySetInnerHTML>, tetapi variabel CSS inline di wadah
//   (`--color-<kunci>`), dan nilainya selalu `var(--token)` Design System. Tanpa tema gelap (FE13).
// - Selector bawaan Recharts yang mencocokkan warna bawaan Recharts lewat atribut stroke dibuang; garis kisi dan kursor diberi
//   token langsung di pemakaiannya, jadi berkas ini lolos penjaga token tanpa pengecualian.
// - Cincin fokus tetap terlihat di permukaan grafik (accessibilityLayer membuatnya bisa difokus), tidak dimatikan.
// - Angka di tooltip diformat pemanggil (`formatValue`), tidak lewat toLocaleString (aturan format, CLAUDE.md 9).
// - Legenda bawaan tidak dipakai: legenda ditulis sebagai teks di luar SVG supaya terbaca pembaca layar.

export type ChartConfig = Record<string, { label: string; color: string }>

const ChartContext = React.createContext<ChartConfig | null>(null)

function useChart() {
  const config = React.useContext(ChartContext)
  if (!config) throw new Error("useChart harus di dalam <ChartContainer />")
  return config
}

function ChartContainer({
  className,
  children,
  config,
  style,
  ...props
}: React.ComponentProps<"div"> & {
  config: ChartConfig
  children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"]
}) {
  const vars = Object.fromEntries(Object.entries(config).map(([key, c]) => [`--color-${key}`, c.color])) as React.CSSProperties
  return (
    <ChartContext.Provider value={config}>
      <div
        data-slot="chart"
        style={{ ...vars, ...style }}
        className={cn(
          "flex w-full justify-center text-xs tabular-nums",
          "[&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-rectangle.recharts-tooltip-cursor]:fill-muted [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border",
          "[&_.recharts-layer]:outline-none [&_.recharts-surface]:rounded-sm [&_.recharts-surface]:outline-none [&_.recharts-surface:focus-visible]:ring-2 [&_.recharts-surface:focus-visible]:ring-ring [&_.recharts-surface:focus-visible]:ring-offset-2",
          className,
        )}
        {...props}
      >
        <RechartsPrimitive.ResponsiveContainer initialDimension={{ width: 320, height: 200 }}>{children}</RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  )
}

const ChartTooltip = RechartsPrimitive.Tooltip

interface TooltipItem {
  dataKey?: unknown
  name?: unknown
  value?: unknown
  color?: string
  payload?: unknown
}

/** Isi tooltip: label (misalnya tanggal) lalu satu baris per seri dengan penanda warna dan angka terformat. */
function ChartTooltipContent({
  active,
  payload,
  label,
  formatLabel,
  formatValue,
}: {
  active?: boolean
  payload?: readonly TooltipItem[]
  label?: unknown
  formatLabel?: (label: unknown, payload: readonly TooltipItem[]) => React.ReactNode
  formatValue: (value: number, key: string) => string
}) {
  const config = useChart()
  if (!active || !payload?.length) return null
  return (
    <div className="grid min-w-40 gap-1.5 rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      {formatLabel && <div className="font-semibold">{formatLabel(label, payload)}</div>}
      {payload.map((item) => {
        const key = String(item.dataKey ?? item.name ?? "")
        const entry = config[key]
        return (
          <div key={key} className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 shrink-0 rounded-xs" style={{ background: entry?.color ?? item.color }} />
            <span className="flex-1 text-muted-foreground">{entry?.label ?? key}</span>
            <span className="font-medium tabular-nums">{typeof item.value === "number" ? formatValue(item.value, key) : "–"}</span>
          </div>
        )
      })}
    </div>
  )
}

export { ChartContainer, ChartTooltip, ChartTooltipContent }
