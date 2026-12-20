import { cn } from "@/lib/utils"

// Baris pilihan formulir pesan (usulan D276): satu panel bergaris pemisah, bukan kartu per nilai, supaya
// tetap dua lapis kotak (D249). Terpilih: latar pucat dan garis 2 px --brand (DS 6.4). Garisnya ring
// inset, jadi baris tidak bergeser saat dipilih.
//
// R5: baris pertama dan terakhir ikut membulat. Tanpa itu sudut ring yang siku terpotong oleh klip
// overflow-hidden panel yang membulat, sehingga garis hijau baris terpilih tampak putus di sudut.
// Radius baris sama dengan panel; klip panel memakai radius dalam (dikurangi garis 1 px) yang lebih kecil,
// jadi lengkung ring berada di dalam klip.
export function ChoiceList({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "divide-y divide-border overflow-hidden rounded-lg border border-border bg-card *:first:rounded-t-lg *:last:rounded-b-lg",
        className,
      )}
    >
      {children}
    </div>
  )
}

/** Tampilan baris terpilih di dalam ChoiceList (DS 6.4), dipakai juga baris buatan sendiri seperti UnitStepper. */
export const SELECTED_ROW = "bg-brand-subtle ring-2 ring-brand ring-inset"

export function ChoiceRow({
  type,
  name,
  value,
  checked,
  onChange,
  title,
  description,
  trailing,
  describedBy,
  focusMark,
  inputRef,
}: {
  type: "radio" | "checkbox"
  name: string
  value: string
  checked: boolean
  onChange: (checked: boolean) => void
  title: React.ReactNode
  description?: React.ReactNode
  trailing?: React.ReactNode
  describedBy?: string
  /** Atribut penanda fokus galat dari OptionPicker. */
  focusMark?: Record<string, string>
  /** Tujuan fokus galat formulir (ref Controller react-hook-form). */
  inputRef?: React.Ref<HTMLInputElement>
}) {
  return (
    <label
      className={cn(
        "flex min-h-14 cursor-pointer touch-manipulation items-center gap-3 px-4 py-3 transition-colors duration-150",
        checked ? SELECTED_ROW : "hover:bg-muted",
      )}
    >
      <input
        ref={inputRef}
        type={type}
        name={name}
        value={value}
        checked={checked}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.checked)}
        {...focusMark}
        className="size-5 shrink-0 cursor-pointer accent-primary outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-base font-medium break-words">{title}</span>
        {description && <span className="text-sm text-muted-foreground">{description}</span>}
      </span>
      {trailing && <span className="shrink-0 text-sm font-semibold tabular-nums">{trailing}</span>}
    </label>
  )
}
