import { Suspense } from "react"
import type { Metadata } from "next"
import { LiveDot } from "@/components/shared/live-dot"
import { Badge } from "@/components/ui/badge"
import { AssistantCard } from "@/features/beranda/components/assistant-card"
import { CategorySections, CategorySectionsSkeleton } from "@/features/beranda/components/category-sections"
import { HeroIllustration } from "@/features/beranda/components/hero-illustration"
import { HeroSearch } from "@/features/beranda/components/hero-search"
import { SystemFacts } from "@/features/beranda/components/system-facts"

const LEAD = "Pilih jasanya, tentukan lokasimu, lalu pantau pekerja sampai tiba. Pembayaranmu ditahan sampai pekerjaan selesai."

export const metadata: Metadata = {
  title: { absolute: "Jasana: jasa panggilan yang datang ke tempatmu" },
  description: LEAD,
}

// FE2: Server Component. Revisi R2 (usulan D408 sampai D413, mockup docs/mockup/hero-beranda-*.html). Hero
// sepenuhnya statis, tanpa data dan tanpa Suspense, jadi tidak ada geseran saat data masuk. Hanya bagian jasa
// per kategori yang mengambil data, dari cache bersama yang diperbarui tiap 5 menit (D413).
export default function BerandaPage() {
  return (
    <div className="flex flex-col gap-10 pb-16 md:gap-14">
      <section
        aria-labelledby="judul-beranda"
        className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-6 md:px-6 md:pt-12 lg:flex-row lg:items-center lg:gap-14 lg:pt-16"
      >
        <div className="flex min-w-0 flex-col gap-4.5 md:gap-6 lg:flex-1">
          <Badge tone="now" className="text-xs md:h-7.5 md:text-sm">
            <LiveDot className="size-1.5" />
            Bisa datang sekarang
          </Badge>
          <h1 id="judul-beranda" className="text-display font-bold md:text-display-lg">
            Jasa panggilan yang datang{" "}
            {/* Sorotan hijau pucat di bawah frasa; box-decoration-clone menjaga sorotan saat frasa terpotong baris. */}
            <span className="bg-linear-to-t from-brand-subtle from-30% to-transparent to-30% box-decoration-clone">
              ke tempatmu
            </span>
            , sekarang atau sesuai jadwal
          </h1>
          <p className="max-w-xl text-base text-muted-foreground md:text-lg">{LEAD}</p>
          <HeroSearch />
          <AssistantCard />
        </div>
        {/* Ilustrasi lebar tetap di lg (seperti mockup), kolom kiri mengambil sisanya untuk kartu pencarian. */}
        <div className="md:max-w-xl lg:w-100 lg:max-w-none lg:shrink-0 xl:w-110">
          <HeroIllustration />
        </div>
      </section>

      <SystemFacts />

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 md:gap-12 md:px-6">
        <Suspense fallback={<CategorySectionsSkeleton />}>
          <CategorySections />
        </Suspense>
      </div>
    </div>
  )
}
