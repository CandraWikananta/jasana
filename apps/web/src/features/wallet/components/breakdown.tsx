import { MoneyText } from "@/components/shared/money-text"

/** Nominal, biaya admin, dan yang diterima (PRD Frontend 5.11). Angkanya dari server, dihitung di withdrawal.ts. */
export function Breakdown({ amount, admin_fee, net_amount }: { amount: number; admin_fee: number; net_amount: number }) {
  return (
    <dl className="flex flex-col gap-2 text-sm">
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">Nominal ditarik</dt>
        <dd>
          <MoneyText amount={amount} />
        </dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">Biaya admin</dt>
        <dd>
          <MoneyText amount={-admin_fee} />
        </dd>
      </div>
      <div className="flex justify-between gap-3 border-t border-border pt-2 font-semibold">
        <dt>Diterima di rekening</dt>
        <dd>
          <MoneyText amount={net_amount} />
        </dd>
      </div>
    </dl>
  )
}
