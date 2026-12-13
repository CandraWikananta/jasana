"use client"

import { ChevronLeft, SearchX } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useId } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { StatusBanner } from "@/components/shared/status-banner"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useSubcategoryAttributes } from "@/features/orders/queries"
import { useMyProvider } from "@/features/providers/queries"
import { ApiError, isNotFound } from "@/lib/api-client"
import { getErrorMessage } from "@/lib/error-messages"
import type { Attribute } from "@/types/api/catalog"
import type { OwnerListing } from "@/types/api/listing"
import { useApplyListing, useMyListing } from "../queries"
import { FaqSection } from "./faq-section"
import { InfoSection } from "./info-section"
import { OptionPricesSection } from "./option-prices-section"
import { PhotosSection } from "./photos-section"
import { SECTION_ANCHOR, SECTION_LABEL, type EditorSection } from "./publish-rules"
import { StatusCard } from "./status-card"
import { UnsavedGuard, useEditorDirty } from "./unsaved-guard"
import { WorkersSection } from "./workers-section"

/**
 * /usaha/jasa/[id] (PRD Frontend 5.9, usulan D358). Setiap bagian punya formulir dan tombol Simpan sendiri karena
 * endpoint-nya terpisah. Formulir dibuang saat halaman ditinggal (D263, D284); perubahan yang belum disimpan
 * diperingatkan (usulan D362).
 */
export function ListingEditorPage({ id }: { id: string }) {
  return (
    <ResetOnLeave>
      <UnsavedGuard>
        <EditorView id={id} />
      </UnsavedGuard>
    </ResetOnLeave>
  )
}

/** /usaha/jasa/baru: jenis jasa, info dasar, dan Spesifikasi; sesudah tersimpan (DRAFT) lanjut ke editor. */
export function ListingCreatePage() {
  return (
    <ResetOnLeave>
      <UnsavedGuard>
        <CreateView />
      </UnsavedGuard>
    </ResetOnLeave>
  )
}

/** Tautan kembali ghost berikon ChevronLeft, bentuk yang sama dengan tautan kembali halaman detail lain. */
function BackLink() {
  return (
    <Button asChild variant="ghost" className="-ml-3 self-start">
      <Link href="/usaha/jasa">
        <ChevronLeft aria-hidden />
        Jasa saya
      </Link>
    </Button>
  )
}

function CreateView() {
  const router = useRouter()
  const apply = useApplyListing()
  const { release } = useEditorDirty()
  return (
    <div className="flex w-full max-w-2xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <BackLink />
        <h1 className="text-h1 font-bold text-balance">Jasa baru</h1>
        <p className="text-base text-muted-foreground text-pretty">
          Mulai dari jenis jasa dan info dasarnya. Jasa tersimpan sebagai draf, lalu kamu mengatur harga Pilihan dan
          pekerjanya sebelum menayangkan.
        </p>
      </header>
      <InfoSection
        mode="create"
        onSaved={async (listing) => {
          await release()
          await apply(listing)
          toast.success("Jasa tersimpan sebagai draf. Lanjutkan dengan Pilihan dan harga.")
          router.replace(`/usaha/jasa/${listing.id}`)
        }}
      />
    </div>
  )
}

function EditorSkeleton() {
  return (
    <div className="grid gap-10 xl:grid-cols-5" aria-busy="true" aria-label="Memuat jasa">
      <div className="flex flex-col gap-6 xl:col-span-3">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-64 w-full rounded-lg" />
        <Skeleton className="h-48 w-full rounded-lg" />
      </div>
      <Skeleton className="h-72 w-full rounded-lg xl:col-span-2" />
    </div>
  )
}

function EditorView({ id }: { id: string }) {
  const listing = useMyListing(id)
  const provider = useMyProvider()
  const attributes = useSubcategoryAttributes(listing.data?.subcategory.id)
  // 404 dari GET attributes: sub-kategori atau kategorinya dinonaktifkan admin.
  const subcategoryGone = attributes.isError && isNotFound(attributes.error)

  let body: React.ReactNode
  if (listing.isError) {
    body = isNotFound(listing.error) ? (
      <EmptyState
        icon={SearchX}
        title="Jasa tidak ditemukan"
        description="Jasa ini sudah dihapus atau bukan milik usahamu."
        action={
          <Button asChild variant="outline">
            <Link href="/usaha/jasa">Kembali ke Jasa saya</Link>
          </Button>
        }
      />
    ) : (
      <ErrorState message={getErrorMessage(listing.error instanceof ApiError ? listing.error.code : null)} onRetry={() => void listing.refetch()} />
    )
  } else if (provider.isError || (attributes.isError && !subcategoryGone)) {
    const error = provider.error ?? attributes.error
    body = (
      <ErrorState
        message={getErrorMessage(error instanceof ApiError ? error.code : null)}
        onRetry={() => {
          void provider.refetch()
          void attributes.refetch()
        }}
      />
    )
  } else if (!listing.data || !provider.data || (!attributes.data && !subcategoryGone)) {
    body = <EditorSkeleton />
  } else {
    body = <Loaded listing={listing.data} defs={subcategoryGone ? null : attributes.data!} providerType={provider.data.provider_type} />
  }

  return (
    <div className="flex w-full flex-col gap-8">
      <header className="flex flex-col gap-2">
        <BackLink />
        <h1 className="text-h1 font-bold text-balance break-words">{listing.data?.title ?? "Kelola jasa"}</h1>
        {listing.data && <p className="text-base text-muted-foreground">{listing.data.subcategory.name}</p>}
      </header>
      {body}
    </div>
  )
}

/** Kunci per bagian: formulir dibentuk ulang dari nilai server setelah bagian ITU tersimpan, tidak saat bagian lain tersimpan. */
const infoKey = (l: OwnerListing) =>
  JSON.stringify([l.title, l.description, l.price, l.estimated_duration_minutes, l.supports_scheduled, l.supports_available_now, l.attributes])

function Loaded({ listing, defs, providerType }: { listing: OwnerListing; defs: Attribute[] | null; providerType: "INDIVIDUAL" | "BUSINESS" }) {
  const apply = useApplyListing()

  return (
    <div className="flex flex-col gap-8">
      {listing.attributes_need_update && listing.status !== "SUSPENDED" && (
        <StatusBanner tone="warning" title="Jasa ini perlu dilengkapi">
          <p>
            Admin menambahkan isian wajib di jenis jasa ini. Lengkapi Spesifikasi dan harga Pilihan dulu. Sebelum itu, info jasa
            lainnya belum bisa disimpan dan jasa belum bisa ditayangkan ulang, tapi tetap bisa dinonaktifkan.
          </p>
        </StatusBanner>
      )}
      {listing.status === "SUSPENDED" && (
        <StatusBanner tone="destructive" title="Ditangguhkan admin">
          <p>Jasa ini tidak tampil di pencarian dan tidak bisa dipesan.</p>
        </StatusBanner>
      )}
      <div className="grid gap-10 xl:grid-cols-5 xl:items-start">
        <div className="xl:order-2 xl:col-span-2">
          <StatusCard listing={listing} defs={defs} providerType={providerType} onSaved={apply} />
        </div>
        <div className="flex min-w-0 flex-col gap-12 xl:order-1 xl:col-span-3">
          <EditorSection section="info">
            <InfoSection key={infoKey(listing)} mode="edit" listing={listing} defs={defs} onSaved={apply} />
          </EditorSection>
          <EditorSection section="pilihan" description="Centang nilai yang kamu layani dan isi tambahan harganya. Pelanggan memilih dari yang dicentang saat memesan.">
            {defs ? (
              <OptionPricesSection key={JSON.stringify(listing.option_prices)} listing={listing} defs={defs} onSaved={apply} />
            ) : (
              <p className="text-sm text-muted-foreground">Jenis jasa ini sedang dinonaktifkan admin, jadi harga Pilihan tidak bisa diubah.</p>
            )}
          </EditorSection>
          <EditorSection section="foto" description="Foto hasil kerja atau alat yang kamu pakai. Pelanggan melihatnya di hasil pencarian dan halaman jasa.">
            <PhotosSection listing={listing} onSaved={apply} />
          </EditorSection>
          <EditorSection section="faq" description="Jawab di muka yang sering ditanyakan, supaya pelanggan tidak ragu memesan.">
            <FaqSection key={JSON.stringify(listing.faqs)} listing={listing} onSaved={apply} />
          </EditorSection>
          {providerType === "BUSINESS" && (
            <EditorSection section="pekerja" description="Pekerja aktif yang boleh ditugaskan ke pesanan jasa ini. Jasa baru bisa tayang kalau ada minimal satu.">
              <WorkersSection key={listing.workers.map((w) => w.id).join()} listing={listing} onSaved={apply} />
            </EditorSection>
          )}
        </div>
      </div>
    </div>
  )
}

function EditorSection({ section, description, children }: { section: EditorSection; description?: string; children: React.ReactNode }) {
  const headingId = useId()
  return (
    <section id={SECTION_ANCHOR[section]} aria-labelledby={headingId} className="flex scroll-mt-24 flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 id={headingId} className="text-h2 font-semibold">
          {SECTION_LABEL[section]}
        </h2>
        {description && <p className="text-sm text-muted-foreground text-pretty">{description}</p>}
      </div>
      {children}
    </section>
  )
}
