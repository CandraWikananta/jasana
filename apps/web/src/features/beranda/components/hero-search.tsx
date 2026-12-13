"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import type { BookingMode } from "@jasana/shared"
import { Search } from "lucide-react"
import { LiveDot } from "@/components/shared/live-dot"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ACTION_ICON } from "@/lib/action-icons"
import { BOOKING_MODE_META } from "@/lib/order-status"
import { buildSearchHref } from "../search-href"
import { LOCATION_MESSAGE, useHeroLocation } from "./use-hero-location"

const ScheduledIcon = BOOKING_MODE_META.SCHEDULED.icon!

/**
 * Kartu pencarian hero (usulan D409). Tanpa JavaScript formulir GET biasa tetap jalan: input tersembunyi
 * membawa mode bawaan Sekarang. Dengan JavaScript, URL disusun buildSearchHref supaya mode dan lokasi
 * terpilih ikut. Sakelar mode memakai Tabs netral D401; panelnya teks petunjuk per mode.
 */
export function HeroSearch() {
  const router = useRouter()
  const [q, setQ] = useState("")
  const [mode, setMode] = useState<BookingMode>("AVAILABLE_NOW")
  const location = useHeroLocation()
  const located = location.status === "located"

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    router.push(buildSearchHref({ q, mode, point: location.point }))
  }

  return (
    <form
      role="search"
      action="/cari"
      method="get"
      onSubmit={submit}
      className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3 md:p-3.5"
    >
      <input type="hidden" name="booking_mode" value={mode} />
      {mode === "AVAILABLE_NOW" && <input type="hidden" name="available_now" value="true" />}

      <div className="flex flex-wrap gap-2 md:gap-2.5">
        {/* Satu baris di sm sampai lg dan mulai xl. Di lg kolom kiri hanya ~500 px, jadi isian dapat baris sendiri. */}
        <div className="relative min-w-0 basis-full sm:basis-0 sm:grow lg:basis-full xl:basis-0">
          <label htmlFor="cari-beranda" className="sr-only">
            Cari jasa
          </label>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="cari-beranda"
            name="q"
            type="search"
            autoComplete="off"
            enterKeyHint="search"
            maxLength={100}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            // Teks versi HP mockup untuk semua lebar: versi desktop ("… atau rias") terpotong di 390 px dan di lg.
            placeholder="Cari jasa, misalnya servis AC"
            className="h-12 pl-11"
          />
        </div>
        <Button
          type="button"
          size="lg"
          variant="outline"
          icon={ACTION_ICON.pakaiLokasi}
          loading={location.status === "locating"}
          aria-pressed={located}
          onClick={located ? location.clear : location.locate}
          className="grow basis-0 px-3.5 text-sm sm:grow-0 sm:basis-auto lg:grow lg:basis-0 xl:grow-0 xl:basis-auto"
        >
          {location.status === "locating" ? "Membaca lokasi…" : located ? "Memakai lokasimu" : "Pakai lokasiku"}
        </Button>
        <Button type="submit" size="lg" icon={ACTION_ICON.cari} className="grow basis-0 px-5 text-sm sm:grow-0 sm:basis-auto lg:grow lg:basis-0 xl:grow-0 xl:basis-auto">
          Cari jasa
        </Button>
      </div>

      <Tabs value={mode} onValueChange={(v) => setMode(v as BookingMode)} className="gap-3">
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
        {/* Panel hanya berisi teks, jadi tidak perlu jadi pemberhentian Tab sendiri. */}
        <TabsContent value="AVAILABLE_NOW" tabIndex={-1} className="flex items-start gap-2 px-1 text-sm text-neutral-subtle-foreground">
          <span aria-hidden className="mt-1.5 inline-block size-2 shrink-0 rounded-full bg-brand glow-brand" />
          Tampilkan jasa yang pekerjanya siap berangkat sekarang.
        </TabsContent>
        <TabsContent value="SCHEDULED" tabIndex={-1} className="flex items-start gap-2 px-1 text-sm text-neutral-subtle-foreground">
          <ScheduledIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          Pilih tanggal dan jam kedatangan, sampai 30 hari ke depan.
        </TabsContent>
      </Tabs>

      <p role="status" className="px-1 text-sm font-medium text-muted-foreground empty:hidden">
        {LOCATION_MESSAGE[location.status] ?? ""}
      </p>
    </form>
  )
}
