import { MoneyText } from "@/components/shared/money-text"
import { Badge } from "@/components/ui/badge"
import { formatDelta, formatRupiah } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PricedLine } from "@/types/api/order"

/**
 * Rincian harga DS 6.2. Bentuk barisnya sama dengan `price` di OrderDto, jadi formulir pesan
 * (perkiraan dari client) dan detail pesanan (angka server) memakai satu komponen. `estimate`
 * menandai angka yang belum final (aturan web 2).
 */
export function PriceBreakdown({
  price,
  estimate = false,
  earning,
  className,
}: {
  price: { listing_base_amount: number; options: PricedLine[]; total_amount: number }
  estimate?: boolean
  /** PRD 5.4 (usulan D312): hanya pemilik. Angka dari server, tidak pernah dihitung di sini (aturan web 6). */
  earning?: { platform_fee: number; provider_earning: number }
  className?: string
}) {
  return (
    <dl className={cn("flex flex-col gap-2.5 text-sm", className)}>
      <div className="flex items-baseline justify-between gap-4">
        <dt className="text-muted-foreground">Harga dasar</dt>
        <dd>
          <MoneyText amount={price.listing_base_amount} />
        </dd>
      </div>
      {price.options.map((line) => (
        <div key={`${line.attribute_key}:${line.option_value ?? ""}`} className="flex items-baseline justify-between gap-4">
          <dt className="flex min-w-0 flex-col text-muted-foreground">
            <span className="break-words">{line.option_value ? `${line.label}: ${line.option_value}` : line.label}</span>
            {line.quantity > 1 && (
              <span className="text-xs tabular-nums">
                {line.quantity} × {formatRupiah(line.unit_delta)}
              </span>
            )}
          </dt>
          <dd className="shrink-0 tabular-nums">{formatDelta(line.amount)}</dd>
        </div>
      ))}
      <div className="flex items-center justify-between gap-4 border-t border-border pt-3">
        <dt className="flex items-center gap-2 font-semibold">
          Total
          {estimate && <Badge tone="outline">Perkiraan</Badge>}
        </dt>
        <dd>
          <MoneyText amount={price.total_amount} className="text-h3 font-bold" />
        </dd>
      </div>
      {earning && (
        <>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-muted-foreground">Komisi platform</dt>
            <dd className="shrink-0 tabular-nums">{formatRupiah(-earning.platform_fee)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 border-t border-border pt-3">
            <dt className="font-semibold">Pendapatan bersih</dt>
            <dd>
              <MoneyText amount={earning.provider_earning} className="font-semibold" />
            </dd>
          </div>
        </>
      )}
    </dl>
  )
}
