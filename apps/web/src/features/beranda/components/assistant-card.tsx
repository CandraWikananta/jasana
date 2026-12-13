import Link from "next/link"
import { ArrowRight, Sparkles } from "lucide-react"
import { filterChipClass } from "@/components/shared/filter-chip"
import { cn } from "@/lib/utils"

const ASISTEN_HREF = "/asisten"

/** Contoh pertanyaan. Mengisi kotak tulis lewat ?isi=, tidak langsung mengirim (D268), jadi kuota Gemini aman. */
export const ASISTEN_EXAMPLES = [
  "AC kamar menetes air",
  "Motor mogok, bisa datang sore ini?",
  "Fotografer wisuda hari Sabtu",
] as const

export const asistenExampleHref = (text: string) => `${ASISTEN_HREF}?isi=${encodeURIComponent(text)}`

/**
 * Usulan D411: satu-satunya titik masuk Asisten di beranda (menggantikan panel "Bingung pilih jasa?" dan tautan
 * hero lama), selain tombol melayang. Chip ikon memakai --card di atas panel pucat: hijau solid hanya untuk aksi
 * Sekarang dan penanda live (DS 1.3). Contoh berupa chip 10 px karena bisa ditekan (D249). Panah tautan
 * penanda arah, bukan ikon aksi D402.
 */
export function AssistantCard() {
  return (
    <section aria-labelledby="judul-asisten" className="flex items-start gap-3.5 rounded-lg bg-brand-subtle p-4 md:p-5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-card text-brand-subtle-foreground">
        <Sparkles aria-hidden className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="judul-asisten" className="text-sm font-bold text-foreground md:text-base">
            Belum tahu jasa apa yang kamu butuhkan?
          </h2>
          <p className="text-sm text-neutral-subtle-foreground">
            Ceritakan masalahnya. Asisten Jasana bantu carikan jasa yang cocok untukmu.
          </p>
        </div>
        <ul aria-label="Contoh pertanyaan" className="flex flex-wrap gap-2">
          {ASISTEN_EXAMPLES.map((text) => (
            <li key={text}>
              <Link
                href={asistenExampleHref(text)}
                className={cn(filterChipClass(false), "h-auto min-h-11 py-2 text-left whitespace-normal")}
              >
                {text}
              </Link>
            </li>
          ))}
        </ul>
        <Link
          href={ASISTEN_HREF}
          className="group flex min-h-11 items-center gap-1.5 self-start rounded-sm text-sm font-bold text-brand-subtle-foreground underline-offset-3 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-brand-subtle"
        >
          <span>
            Tanya Asisten <span translate="no">Jasana</span>
          </span>
          <ArrowRight
            aria-hidden
            className="size-4 transition-transform duration-150 ease-out group-hover:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
          />
        </Link>
      </div>
    </section>
  )
}
