"use client"

import { useId, useState } from "react"
import { LiveDot } from "@/components/shared/live-dot"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { AssistantCard } from "@/features/beranda/components/assistant-card"
import { ACTION_ICON } from "@/lib/action-icons"
import { BOOKING_MODE_META } from "@/lib/order-status"

const ScheduledIcon = BOOKING_MODE_META.SCHEDULED.icon!

// Hero beranda revisi R2 (usulan D408 sampai D411): badge, judul fakta (D249) skala `display` (D247) dengan
// sorotan --brand-subtle, kartu pencarian dengan sakelar mode bergaya tab netral (D401), lalu kartu Asisten.
// Ilustrasi kartu pesanan dan jasa per kategori hanya di beranda asli.
//
// Peraga memakai container query (@3xl setara `md`, @xl setara `sm`) supaya bingkai 390 px di halaman ini tetap
// menampilkan ukuran HP. Di aplikasi asli: features/beranda/components/hero-search.tsx dengan media query.
export function HeroSearch() {
  const id = useId()
  const [mode, setMode] = useState("AVAILABLE_NOW")

  return (
    <div className="flex flex-col gap-4.5 py-2 @3xl:gap-6 @3xl:py-6">
      <Badge tone="now">
        <LiveDot className="size-1.5" />
        Bisa datang sekarang
      </Badge>
      <h2 className="max-w-2xl text-display font-bold @3xl:text-display-lg">
        Jasa panggilan yang datang{" "}
        <span className="bg-linear-to-t from-brand-subtle from-30% to-transparent to-30% box-decoration-clone">ke tempatmu</span>,
        sekarang atau sesuai jadwal
      </h2>
      <p className="max-w-xl text-base text-muted-foreground">
        Pilih jasanya, tentukan lokasimu, lalu pantau pekerja sampai tiba. Pembayaranmu ditahan sampai pekerjaan selesai.
      </p>

      <form role="search" className="flex max-w-2xl flex-col gap-3 rounded-lg border border-border bg-card p-3" onSubmit={(e) => e.preventDefault()}>
        <div className="flex flex-wrap gap-2">
          <Label htmlFor={`${id}-q`} className="sr-only">
            Cari jasa
          </Label>
          <Input
            id={`${id}-q`}
            name="q"
            type="search"
            autoComplete="off"
            placeholder="Cari jasa, misalnya servis AC atau rias"
            className="h-12 basis-full @xl:basis-0 @xl:grow"
          />
          <Button type="button" size="lg" variant="outline" icon={ACTION_ICON.pakaiLokasi} className="grow basis-0 px-4 @xl:grow-0 @xl:basis-auto">
            Pakai lokasiku
          </Button>
          <Button type="submit" size="lg" icon={ACTION_ICON.cari} className="grow basis-0 px-5 @xl:grow-0 @xl:basis-auto">
            Cari jasa
          </Button>
        </div>
        <Tabs value={mode} onValueChange={setMode} className="gap-3">
          <TabsList aria-label="Mode pemesanan" className="w-full">
            <TabsTrigger value="AVAILABLE_NOW">
              <LiveDot className="size-1.5" />
              Sekarang
            </TabsTrigger>
            <TabsTrigger value="SCHEDULED">
              <ScheduledIcon aria-hidden />
              Terjadwal
            </TabsTrigger>
          </TabsList>
          <TabsContent value="AVAILABLE_NOW" tabIndex={-1} className="px-1 text-sm text-neutral-subtle-foreground">
            Tampilkan jasa yang pekerjanya siap berangkat sekarang.
          </TabsContent>
          <TabsContent value="SCHEDULED" tabIndex={-1} className="px-1 text-sm text-neutral-subtle-foreground">
            Pilih tanggal dan jam kedatangan, sampai 30 hari ke depan.
          </TabsContent>
        </Tabs>
      </form>

      <div className="max-w-2xl">
        <AssistantCard />
      </div>
    </div>
  )
}
