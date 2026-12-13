import { KeyRound, MapPinCheck, ShieldCheck, type LucideIcon } from "lucide-react"

// Usulan D408: tiga fakta sistem di bawah hero, bukan klaim (D249). Masing-masing dijaga backend: check-in
// dalam radius, kode verifikasi untuk menyelesaikan pesanan, dan dana ditahan sampai selesai. Di HP cukup
// satu baris pendek per fakta; mulai md kartu dengan satu kalimat penjelas (teks dari mockup R2).
const FACTS: { icon: LucideIcon; short: string; title: string; text: string }[] = [
  {
    icon: MapPinCheck,
    short: "Lokasi pekerja dicek saat tiba",
    title: "Lokasi dicek saat tiba",
    text: "Pekerja hanya bisa menandai tiba kalau berada di dekat alamatmu.",
  },
  {
    icon: KeyRound,
    short: "Selesai dengan kode verifikasi",
    title: "Kode verifikasi",
    text: "Pesanan baru selesai setelah kamu memberikan kode ke pekerja.",
  },
  {
    icon: ShieldCheck,
    short: "Dana ditahan sampai pekerjaan selesai",
    title: "Dana ditahan",
    text: "Pembayaranmu baru diteruskan ke penyedia setelah pekerjaan selesai.",
  },
]

export function SystemFacts() {
  return (
    <section aria-labelledby="judul-fakta" className="mx-auto w-full max-w-6xl px-4 md:px-6">
      <h2 id="judul-fakta" className="sr-only">
        Cara Jasana menjaga pesananmu
      </h2>
      <ul className="flex flex-col gap-2.5 md:grid md:grid-cols-3 md:gap-4">
        {FACTS.map(({ icon: Icon, short, title, text }) => (
          <li
            key={title}
            className="flex items-center gap-3 md:items-start md:gap-3.5 md:rounded-lg md:border md:border-border md:bg-card md:p-4.5"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-subtle text-brand-subtle-foreground md:size-10">
              <Icon aria-hidden className="size-5" />
            </span>
            <p className="text-sm font-semibold md:hidden">{short}</p>
            <div className="hidden md:block">
              <p className="text-base font-bold">{title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
