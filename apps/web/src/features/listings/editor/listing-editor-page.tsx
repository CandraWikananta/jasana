"use client"

import { ChevronLeft, SearchX } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useId, useRef, useState } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { EnumBadge } from "@/components/shared/status-badge"
import { StatusBanner } from "@/components/shared/status-banner"
import { Stepper } from "@/components/shared/stepper"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useSubcategoryAttributes } from "@/features/orders/queries"
import { useMyProvider } from "@/features/providers/queries"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError, isNotFound } from "@/lib/api-client"
import { LISTING_STATUS_META } from "@/lib/enum-labels"
import { getErrorMessage } from "@/lib/error-messages"
import type { Attribute } from "@/types/api/catalog"
import type { OwnerListing } from "@/types/api/listing"
import type { ProviderType } from "@/types/api/provider"
import { useApplyListing, useMyListing } from "../queries"
import { editorSteps, initialStep, STEP_LABEL, STEP_SECTIONS, stepDone, stepOf, type EditorStep } from "./editor-steps"
import { FaqSection } from "./faq-section"
import { InfoSection } from "./info-section"
import { OptionPricesSection } from "./option-prices-section"
import { PhotosSection } from "./photos-section"
import { publishRules } from "./publish-rules"
import { StatusCard } from "./status-card"
import { UnsavedGuard, useEditorDirty } from "./unsaved-guard"
import { WorkersSection } from "./workers-section"

/**
 * /usaha/jasa/[id] (PRD Frontend 5.9, usulan D358, langkah R5 usulan D437). Setiap bagian punya formulir dan tombol
 * Simpan sendiri karena endpoint-nya terpisah; langkah hanya memilih bagian yang tampil, dan semua bagian tetap
 * terpasang supaya isian belum disimpan tidak hilang saat pindah langkah. Formulir dibuang saat halaman ditinggal
 * (D263, D284); perubahan yang belum disimpan diperingatkan (usulan D362).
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

/** Satu kolom di tengah area usaha (R5). 768 px supaya lima label langkah muat di samping lingkarannya. */
const COLUMN = "mx-auto flex w-full max-w-3xl flex-col gap-8"

function CreateView() {
  const router = useRouter()
  const apply = useApplyListing()
  const provider = useMyProvider()
  const { release } = useEditorDirty()
  const steps = editorSteps(provider.data?.provider_type ?? "BUSINESS")
  return (
    <div className={COLUMN}>
      <header className="flex flex-col gap-2">
        <BackLink />
        <h1 className="text-h1 font-bold text-balance">Jasa baru</h1>
        <p className="text-base text-muted-foreground text-pretty">
          Mulai dari jenis jasa dan info dasarnya. Jasa tersimpan sebagai draf, lalu kamu mengatur harga Pilihan dan
          pekerjanya sebelum menayangkan.
        </p>
      </header>
      {/* Langkah lain baru bisa dibuka setelah drafnya tersimpan. */}
      {provider.data && <EditorStepper steps={steps} current={0} isDone={() => false} />}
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
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Memuat jasa">
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-8 w-1/2" />
      <Skeleton className="h-64 w-full rounded-lg" />
      <Skeleton className="h-48 w-full rounded-lg" />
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
    <div className={COLUMN}>
      <header className="flex flex-col gap-2">
        <BackLink />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="min-w-0 text-h1 font-bold text-balance break-words">{listing.data?.title ?? "Kelola jasa"}</h1>
          {listing.data && <EnumBadge meta={LISTING_STATUS_META[listing.data.status]} />}
        </div>
        {listing.data && <p className="text-base text-muted-foreground">{listing.data.subcategory.name}</p>}
      </header>
      {body}
    </div>
  )
}

/** Kunci per bagian: formulir dibentuk ulang dari nilai server setelah bagian ITU tersimpan, tidak saat bagian lain tersimpan. */
const infoKey = (l: OwnerListing) =>
  JSON.stringify([l.title, l.description, l.price, l.estimated_duration_minutes, l.supports_scheduled, l.supports_available_now, l.attributes])

const STEP_DESCRIPTION: Partial<Record<EditorStep, string>> = {
  pilihan: "Centang nilai yang kamu layani dan isi tambahan harganya. Pelanggan memilih dari yang dicentang saat memesan.",
  pekerja: "Pekerja aktif yang boleh ditugaskan ke pesanan jasa ini. Jasa baru bisa tayang kalau ada minimal satu.",
  tayang: "Periksa syarat tayang, lalu tayangkan supaya pelanggan bisa menemukan jasamu.",
}

const stepHeadingId = (step: EditorStep) => `langkah-jasa-${step}`

function EditorStepper({
  steps,
  current,
  isDone,
  onSelect,
  isMarked,
}: {
  steps: EditorStep[]
  current: number
  isDone: (index: number) => boolean
  onSelect?: (index: number) => void
  isMarked?: (index: number) => boolean
}) {
  return (
    <Stepper
      label="Langkah jasa"
      steps={steps.map((step) => ({ id: step, label: STEP_LABEL[step] }))}
      current={current}
      isDone={isDone}
      canSelect={() => Boolean(onSelect)}
      onSelect={onSelect}
      marked={isMarked}
      markLabel="belum disimpan"
      labelsFrom="3xl"
    />
  )
}

function Loaded({ listing, defs, providerType }: { listing: OwnerListing; defs: Attribute[] | null; providerType: ProviderType }) {
  const apply = useApplyListing()
  const { dirty, saveSections } = useEditorDirty()
  const rules = publishRules({ listing, defs, providerType, dirty })
  const steps = editorSteps(providerType)
  // Dihitung sekali saat editor dibuka; sesudahnya langkah milik pemilik.
  const [step, setStep] = useState<EditorStep>(() => initialStep(steps, listing, rules))
  const [advancing, setAdvancing] = useState(false)
  const stepperRef = useRef<HTMLDivElement>(null)
  const index = steps.indexOf(step)
  const prev = steps[index - 1]
  const next = steps[index + 1]
  const dirtySections = (s: EditorStep) => STEP_SECTIONS[s].filter((section) => dirty.includes(section))

  // Pindah langkah: kembali ke atas langkah dan fokus ke judulnya, supaya pembaca layar tahu isinya berganti.
  const previous = useRef(step)
  useEffect(() => {
    if (previous.current === step) return
    previous.current = step
    stepperRef.current?.scrollIntoView({ block: "start" })
    document.getElementById(stepHeadingId(step))?.focus()
  }, [step])

  // "Simpan dan lanjut" (R5): simpan bagian langkah ini yang berubah, lalu pindah hanya kalau semuanya tersimpan.
  // Kalau gagal, galatnya tampil di bagian itu seperti tombol Simpan-nya sendiri dan langkah tidak berpindah.
  async function saveAndNext(target: EditorStep) {
    setAdvancing(true)
    try {
      if (await saveSections(dirtySections(step))) setStep(target)
    } finally {
      setAdvancing(false)
    }
  }

  const shown = (s: EditorStep) => s === step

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
      <div ref={stepperRef} className="scroll-mt-24">
        <EditorStepper
          steps={steps}
          current={index}
          isDone={(i) => stepDone(steps[i]!, listing, rules)}
          onSelect={(i) => setStep(steps[i]!)}
          // Pindah lewat stepper saat ada perubahan tetap boleh: bagiannya tetap terpasang, jadi isian tidak hilang.
          isMarked={(i) => dirtySections(steps[i]!).length > 0}
        />
      </div>

      <EditorStepPanel step="info" shown={shown("info")}>
        <InfoSection key={infoKey(listing)} mode="edit" listing={listing} defs={defs} onSaved={apply} />
      </EditorStepPanel>
      <EditorStepPanel step="pilihan" shown={shown("pilihan")}>
        {defs ? (
          <OptionPricesSection key={JSON.stringify(listing.option_prices)} listing={listing} defs={defs} onSaved={apply} />
        ) : (
          <p className="text-sm text-muted-foreground">Jenis jasa ini sedang dinonaktifkan admin, jadi harga Pilihan tidak bisa diubah.</p>
        )}
      </EditorStepPanel>
      <EditorStepPanel step="foto" shown={shown("foto")}>
        <SubSection title="Foto" description="Foto hasil kerja atau alat yang kamu pakai. Pelanggan melihatnya di hasil pencarian dan halaman jasa.">
          <PhotosSection listing={listing} onSaved={apply} />
        </SubSection>
        <SubSection title="FAQ" description="Jawab di muka yang sering ditanyakan, supaya pelanggan tidak ragu memesan.">
          <FaqSection key={JSON.stringify(listing.faqs)} listing={listing} onSaved={apply} />
        </SubSection>
      </EditorStepPanel>
      {providerType === "BUSINESS" && (
        <EditorStepPanel step="pekerja" shown={shown("pekerja")}>
          <WorkersSection key={listing.workers.map((w) => w.id).join()} listing={listing} onSaved={apply} />
        </EditorStepPanel>
      )}
      <EditorStepPanel step="tayang" shown={shown("tayang")}>
        <StatusCard listing={listing} defs={defs} providerType={providerType} onSaved={apply} onOpenSection={(section) => setStep(stepOf(section))} />
      </EditorStepPanel>

      <nav aria-label="Pindah langkah" className="flex flex-col-reverse gap-2 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
        {prev ? (
          <Button variant="outline" size="lg" disabled={advancing} onClick={() => setStep(prev)}>
            Sebelumnya
          </Button>
        ) : (
          <span aria-hidden />
        )}
        {next &&
          (dirtySections(step).length > 0 ? (
            // key sendiri: dua tombol ini bertukar di tempat yang sama dan tidak boleh dipakai ulang React.
            <Button key="simpan-lanjut" icon={ACTION_ICON.simpan} size="lg" loading={advancing} onClick={() => void saveAndNext(next)}>
              {advancing ? "Menyimpan…" : "Simpan dan lanjut"}
            </Button>
          ) : (
            <Button key="berikutnya" variant="outline" size="lg" onClick={() => setStep(next)}>
              Berikutnya: {STEP_LABEL[next]}
            </Button>
          ))}
      </nav>
    </div>
  )
}

/** Satu langkah. Tetap terpasang saat tersembunyi (atribut hidden), supaya isian dan laporan belum-disimpannya bertahan. */
function EditorStepPanel({ step, shown, children }: { step: EditorStep; shown: boolean; children: React.ReactNode }) {
  const description = STEP_DESCRIPTION[step]
  return (
    <section hidden={!shown} aria-labelledby={stepHeadingId(step)} className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 id={stepHeadingId(step)} tabIndex={-1} className="text-h2 font-semibold outline-none">
          {STEP_LABEL[step]}
        </h2>
        {description && <p className="text-sm text-muted-foreground text-pretty">{description}</p>}
      </div>
      {children}
    </section>
  )
}

function SubSection({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 pb-4">
      <div className="flex flex-col gap-1">
        <h3 id={headingId} className="text-h3 font-semibold">
          {title}
        </h3>
        <p className="text-sm text-muted-foreground text-pretty">{description}</p>
      </div>
      {children}
    </section>
  )
}
