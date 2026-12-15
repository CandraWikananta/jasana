"use client"

import { Check, ChevronDown } from "lucide-react"
import { Popover as PopoverPrimitive } from "radix-ui"
import { useEffect, useRef, useState } from "react"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/** Menyelesaikan ketikan yang belum dipilih: true kalau cocok atau kosong, false kalau tidak ada di daftar. */
export type SettlePending = () => boolean

/**
 * Isian teks dengan daftar pilihan (usulan D427), pola WAI-ARIA combobox "list autocomplete": fokus tetap di isian,
 * pilihan aktif ditunjuk aria-activedescendant. Popover Radix hanya dipakai untuk posisi dan klik di luar. Nilai
 * hanya berubah saat pilihan diambil, ketikannya cocok, atau teksnya dikosongkan; ketikan lain kembali ke nilai
 * terakhir saat isian ditinggalkan.
 */
export function Combobox({
  id,
  name,
  label,
  value,
  onChange,
  onBlur,
  filter,
  match,
  onPending,
  inputRef,
  disabled,
  placeholder,
  invalid,
  describedBy,
}: {
  id: string
  name: string
  /** Nama daftar untuk pembaca layar; label isiannya sendiri lewat <label htmlFor>. */
  label: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  /** Pilihan untuk ketikan ini; ketikan kosong berarti seluruhnya. */
  filter: (query: string) => string[]
  /** Pilihan yang sama dengan ketikan, atau null. */
  match: (text: string) => string | null
  /**
   * Ketikan yang belum diselesaikan. Tombol kirim tidak memindahkan fokus (keepFieldFocus), jadi formulir harus
   * menyelesaikannya sendiri sebelum mengirim supaya ketikan tidak hilang diam-diam.
   */
  onPending?: (settle: SettlePending | null) => void
  inputRef?: React.Ref<HTMLInputElement>
  disabled?: boolean
  placeholder?: string
  invalid?: boolean
  describedBy?: string
}) {
  const [open, setOpen] = useState(false)
  /** null selama pengguna belum mengetik: isian menampilkan nilai apa adanya. */
  const [query, setQuery] = useState<string | null>(null)
  const [active, setActive] = useState(-1)
  const boxRef = useRef<HTMLDivElement>(null)
  const listId = `${id}-daftar`
  const optionId = (index: number) => `${id}-pilihan-${index}`
  const options = open ? filter(query ?? "") : []

  useEffect(() => {
    if (open && active >= 0) document.getElementById(`${id}-pilihan-${active}`)?.scrollIntoView({ block: "nearest" })
  }, [open, active, id])

  function show() {
    if (open || disabled) return
    setActive(filter(query ?? "").indexOf(value))
    setOpen(true)
  }

  function close() {
    setOpen(false)
    setQuery(null)
    onPending?.(null)
  }

  function commit(next: string) {
    if (next !== value) onChange(next)
    close()
  }

  function settle(text: string): boolean {
    const next = text.trim() === "" ? "" : match(text)
    if (next === null) return false
    commit(next)
    return true
  }

  function type(text: string) {
    setQuery(text)
    setActive(text.trim() ? 0 : -1)
    setOpen(true)
    onPending?.(() => settle(text))
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const last = options.length - 1
    const move = (index: number) => {
      event.preventDefault()
      setActive(index)
    }
    switch (event.key) {
      case "ArrowDown":
        if (open) return move(active >= last ? 0 : active + 1)
        event.preventDefault()
        return show()
      case "ArrowUp":
        if (open) return move(active <= 0 ? last : active - 1)
        event.preventDefault()
        return show()
      case "Home":
        return open ? move(0) : undefined
      case "End":
        return open ? move(last) : undefined
      case "Enter":
        if (!open) return
        // Selama daftar terbuka Enter memilih, bukan mengirim formulir.
        event.preventDefault()
        if (options[active] !== undefined) commit(options[active])
        else if (query !== null) settle(query)
        return
      case "Escape":
        if (!open) return
        event.stopPropagation()
        return close()
    }
  }

  return (
    // Klik di luar hanya menutup daftarnya. Ketikannya diselesaikan onBlur, atau formulir lewat onPending kalau yang
    // diklik tombol kirim (fokus tidak pindah).
    <PopoverPrimitive.Root open={open} onOpenChange={(next) => !next && setOpen(false)}>
      <PopoverPrimitive.Anchor asChild>
        <div ref={boxRef} className="relative">
          <Input
            ref={inputRef}
            id={id}
            name={name}
            role="combobox"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={open && options[active] !== undefined ? optionId(active) : undefined}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            // Saran alamat dari browser menutupi daftar ini.
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            placeholder={placeholder}
            className="pr-10"
            value={query ?? value}
            onChange={(event) => type(event.target.value)}
            onClick={show}
            onKeyDown={onKeyDown}
            onBlur={() => {
              if (query === null || !settle(query)) close()
              onBlur?.()
            }}
          />
          <ChevronDown aria-hidden className="pointer-events-none absolute top-3 right-3 size-5 text-muted-foreground" />
          <span role="status" className="sr-only">
            {open && query !== null ? (options.length === 0 ? "Tidak ada yang cocok" : `${options.length} pilihan`) : ""}
          </span>
        </div>
      </PopoverPrimitive.Anchor>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          role={undefined}
          align="start"
          sideOffset={6}
          collisionPadding={8}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          // Esc ditangani onKeyDown isian, yang juga mengembalikan nilainya.
          onEscapeKeyDown={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            if (boxRef.current?.contains(event.target as Node)) event.preventDefault()
          }}
          className="z-50 flex max-h-(--radix-popover-content-available-height) w-(--radix-popover-trigger-width) flex-col overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-md"
        >
          {options.length === 0 && <p className="px-4 py-3 text-sm text-muted-foreground">Tidak ada yang cocok.</p>}
          <ul
            id={listId}
            role="listbox"
            aria-label={label}
            // Isian tetap memegang fokus saat pilihan ditekan atau daftar digulir.
            onMouseDown={(event) => event.preventDefault()}
            className={cn("max-h-72 min-h-0 overflow-y-auto overscroll-contain p-1", options.length === 0 && "hidden")}
          >
            {options.map((option, index) => (
              <li
                key={option}
                id={optionId(index)}
                role="option"
                aria-selected={option === value}
                onClick={() => commit(option)}
                onMouseMove={() => index !== active && setActive(index)}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-sm px-3 py-2 text-sm select-none",
                  index === active && "bg-accent text-accent-foreground",
                  option === value && "font-semibold",
                )}
              >
                {option}
                {option === value && <Check aria-hidden className="size-4 shrink-0 text-brand-strong" />}
              </li>
            ))}
          </ul>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}
