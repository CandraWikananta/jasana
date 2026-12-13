import { CircleCheck, MapPin, Star, Wrench } from "lucide-react"
import { LiveDot } from "@/components/shared/live-dot"
import { ModeBadge } from "@/components/shared/mode-badge"
import { buttonVariants } from "@/components/ui/button"
import { ACTION_ICON } from "@/lib/action-icons"
import { formatRating, formatRupiah } from "@/lib/format"
import { cn } from "@/lib/utils"
import { IllustrationMotion } from "./illustration-motion"
import "./hero-illustration.css"

// Usulan D410: ilustrasi STATIS berdata contoh (bukan pesanan sungguhan) yang menunjukkan alur pesanan Sekarang.
// Bagi pembaca layar satu gambar berlabel; isinya aria-hidden dan inert, jadi tombol "Pesan" tidak bisa difokus.
// Peta berupa SVG ber-viewBox dengan width/height, sehingga tingginya diketahui sebelum CSS dimuat (tanpa CLS) dan
// ikut menyusut di kolom sempit. Penanda mengikuti DS 5: tujuan MapPin hitam bergaris putih, penanggung jawab
// lingkaran --brand bergaris --brand-foreground.
// Mulai md versi penuh (kepala, peta, stepper, penanggung jawab, kode); di bawahnya versi ringkas (peta kecil dan
// stepper), sesuai mockup HP R2.

const LABEL = "Ilustrasi contoh pesanan: pekerja menuju lokasimu, tiba, lalu pesanan selesai dengan kode verifikasi"
const MessageIcon = ACTION_ICON.pesanDalamOrder
const CODE = "482917"

export function HeroIllustration() {
  return (
    <IllustrationMotion
      role="img"
      aria-label={LABEL}
      inert
      className="hero-ill-root flex flex-col gap-3.5 rounded-xl border border-border bg-card p-3.5 md:gap-4.5 md:p-5"
    >
      <div aria-hidden className="contents">
        <div className="hidden items-center justify-between gap-3 md:flex">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-muted text-neutral-subtle-foreground">
              <Wrench className="size-5.5" />
            </span>
            <div className="min-w-0">
              <p className="text-base font-bold">Servis AC panggilan</p>
              <p className="mt-0.5 text-sm text-muted-foreground">{formatRupiah(140_000)} · Sudah dibayar</p>
            </div>
          </div>
          <ModeBadge mode="AVAILABLE_NOW" />
        </div>

        <div className="relative overflow-hidden rounded-lg bg-muted">
          <FullMap />
          <CompactMap />
          <StatusCard />
        </div>

        <Stepper />

        <div className="hidden items-center justify-between gap-3 border-t border-border pt-4 md:flex">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-sm font-bold text-brand-subtle-foreground">
              BS
            </span>
            <div>
              <p className="text-sm font-bold">Bagus S.</p>
              <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">
                Penanggung jawab ·
                <Star className="size-3.5 fill-rating text-rating-stroke" />
                <span className="font-semibold text-foreground tabular-nums">{formatRating(4.9)}</span>
              </p>
            </div>
          </div>
          <span className={buttonVariants({ variant: "outline", size: "sm" })}>
            <MessageIcon />
            Pesan
          </span>
        </div>

        <div className="hidden items-center justify-between gap-3 border-t border-border pt-4 md:flex">
          <div className="min-w-0">
            <p className="text-sm font-bold">Kode verifikasi</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Berikan ke pekerja setelah pekerjaan selesai</p>
          </div>
          <div className="flex shrink-0 gap-1.5">
            {CODE.split("").map((digit, i) => (
              <span
                key={i}
                className="flex h-9.5 w-7 items-center justify-center rounded-sm border border-border-strong bg-card text-base font-bold tabular-nums"
              >
                {digit}
              </span>
            ))}
          </div>
        </div>
      </div>
    </IllustrationMotion>
  )
}

/** Teks status bergantian di satu sel grid, jadi kartunya tidak berubah ukuran. */
function StatusCard() {
  const row = "col-start-1 row-start-1 flex items-center gap-2"
  return (
    <div className="absolute top-2.5 left-2.5 grid rounded-md border border-border bg-card px-3 py-2 text-xs font-semibold whitespace-nowrap md:top-4 md:left-4 md:px-3.5 md:py-2.5 md:text-sm">
      <span className={cn(row, "hero-ill-status1")}>
        <span className="size-2 shrink-0 rounded-full bg-brand" />
        Pesanan diterima penyedia
      </span>
      <span className={cn(row, "hero-ill-status2")}>
        <LiveDot />
        <span className="md:hidden">Menuju lokasimu · 8 menit</span>
        <span className="hidden md:inline">Pekerja menuju lokasimu · 8 menit</span>
      </span>
      <span className={cn(row, "hero-ill-status3")}>
        <MapPin className="size-4 shrink-0 text-brand-strong" />
        Pekerja tiba di lokasimu
      </span>
      <span className={cn(row, "hero-ill-status4", "text-success-subtle-foreground")}>
        <CircleCheck className="size-4 shrink-0 text-success" />
        Pekerjaan selesai
      </span>
    </div>
  )
}

const STEPS = ["Dipesan", "Diterima", "Menuju lokasi", "Tiba di lokasi", "Selesai"] as const
const STEP_FILL = [null, null, "hero-ill-step3", "hero-ill-step4", "hero-ill-step5"] as const

function Stepper() {
  return (
    <ol className="grid grid-cols-5 gap-1.5 md:gap-2">
      {STEPS.map((label, i) => {
        const fill = STEP_FILL[i]
        return (
          <li key={label} className="flex flex-col gap-1.5 md:gap-2">
            <span className={cn("relative h-1.5 overflow-hidden rounded-full", fill ? "bg-border" : "bg-brand")}>
              {fill && <span className={cn("absolute inset-0", i === 4 ? "bg-success" : "bg-brand", fill)} />}
            </span>
            <span className="text-xs leading-tight font-semibold text-neutral-subtle-foreground">{label}</span>
          </li>
        )
      })}
    </ol>
  )
}

/** Garis rute dasar dan garis yang tergambar; pathLength 100 supaya stroke-dashoffset berupa persen. */
function Route({ d, width }: { d: string; width: [under: number, over: number] }) {
  return (
    <>
      <path d={d} pathLength={100} fill="none" strokeWidth={width[0]} strokeLinecap="round" strokeLinejoin="round" className="stroke-brand-subtle" />
      <path
        d={d}
        pathLength={100}
        fill="none"
        strokeWidth={width[1]}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-brand-hover hero-ill-route"
      />
    </>
  )
}

function Worker({ r, className }: { r: number; className: string }) {
  return (
    <g className={className}>
      <circle r={r + 5} className="fill-brand-glow" />
      <circle r={r} strokeWidth={2} className="fill-brand stroke-brand-foreground" />
    </g>
  )
}

function FullMap() {
  const route = "M60 250H140V170H380V90H450"
  return (
    <svg width={520} height={400} viewBox="0 0 520 400" className="hidden h-auto w-full md:block">
      <rect x="160" y="190" width="90" height="50" rx="10" className="fill-brand-subtle" />
      <rect x="400" y="110" width="100" height="50" rx="10" className="fill-brand-subtle" />
      <rect x="20" y="110" width="100" height="42" rx="8" className="fill-border" />
      <rect x="280" y="268" width="80" height="50" rx="8" className="fill-border" />
      <rect x="20" y="270" width="100" height="46" rx="10" className="fill-brand-subtle" />
      <rect x="400" y="346" width="104" height="40" rx="8" className="fill-border" />
      <rect x="160" y="346" width="80" height="40" rx="8" className="fill-border" />
      <g strokeLinecap="round" className="stroke-card">
        <path d="M0 90H520M0 250H520M140 0V400M380 0V400" strokeWidth={16} />
        <path d="M0 170H520M0 330H520M260 0V400" strokeWidth={9} />
      </g>
      <Route d={route} width={[14, 5]} />
      <circle cx="60" cy="250" r="5" strokeWidth={2} className="fill-card stroke-muted-foreground" />
      <circle cx="450" cy="90" r="11" fill="none" strokeWidth={2} className="stroke-brand hero-ill-ring" />
      <Worker r={8} className="hero-ill-worker-full" />
      <MapPin x={433} y={58} size={34} strokeWidth={1.5} className="fill-primary text-primary-foreground" />
      <Label x={404} y={22} width={86} height={26} />
    </svg>
  )
}

function CompactMap() {
  const route = "M24 150H96V96H236V40H290"
  return (
    <svg width={322} height={180} viewBox="0 0 322 180" className="block h-auto w-full md:hidden">
      <rect x="110" y="110" width="50" height="30" rx="7" className="fill-brand-subtle" />
      <rect x="250" y="110" width="60" height="30" rx="7" className="fill-brand-subtle" />
      <rect x="14" y="60" width="70" height="26" rx="6" className="fill-border" />
      <g strokeLinecap="round" className="stroke-card">
        <path d="M0 40H322M0 150H322M96 0V180M236 0V180" strokeWidth={12} />
        <path d="M0 96H322M170 0V180" strokeWidth={7} />
      </g>
      <Route d={route} width={[11, 4]} />
      <circle cx="24" cy="150" r="4" strokeWidth={2} className="fill-card stroke-muted-foreground" />
      <circle cx="290" cy="40" r="9" fill="none" strokeWidth={2} className="stroke-brand hero-ill-ring" />
      <Worker r={6.5} className="hero-ill-worker-compact" />
      <MapPin x={276} y={14} size={28} strokeWidth={1.5} className="fill-primary text-primary-foreground" />
      <Label x={244} y={56} width={72} height={22} />
    </svg>
  )
}

/** Label "Tempatmu": pill --primary bertulisan --primary-foreground (DS 5, penanda lokasi layanan). */
function Label({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} rx={height / 2} className="fill-primary" />
      <text
        x={x + width / 2}
        y={y + height / 2}
        textAnchor="middle"
        dominantBaseline="central"
        className="fill-primary-foreground text-xs font-bold"
      >
        Tempatmu
      </text>
    </g>
  )
}
