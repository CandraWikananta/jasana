"use client"

import Link from "next/link"
import { LINK_CLASS } from "@/components/shared/link-class"
import { EnumBadge } from "@/components/shared/status-badge"
import { StatusBanner } from "@/components/shared/status-banner"
import { Button } from "@/components/ui/button"
import { ACTION_ICON } from "@/lib/action-icons"
import { KYC_DOCUMENT_LABEL, KYC_DOCUMENT_STATUS_META, PROVIDER_TYPE_OWNER_LABEL } from "@/lib/enum-labels"
import { formatTanggalJam } from "@/lib/time"
import { cn } from "@/lib/utils"
import type { KycDocument } from "@/types/api/admin"
import type { ProviderDetail, RequiredDocument } from "@/types/api/provider"
import { rejectedDocuments } from "../registration"
import { formatRadiusInput } from "../schemas"

/** Nama dokumen yang kurang (`missing_documents`), dalam bahasa glosarium (D340). */
export const REQUIRED_DOCUMENT_LABEL: Record<RequiredDocument, string> = {
  KTP: KYC_DOCUMENT_LABEL.KTP,
  SELFIE_KTP: KYC_DOCUMENT_LABEL.SELFIE_KTP,
  NPWP_OR_BUSINESS_LICENSE: `${KYC_DOCUMENT_LABEL.NPWP} atau ${KYC_DOCUMENT_LABEL.BUSINESS_LICENSE.toLowerCase()}`,
}

/** Bentuk di tengah kalimat: "swafoto", bukan "Swafoto". */
const REQUIRED_DOCUMENT_IN_SENTENCE: Record<RequiredDocument, string> = {
  KTP: "KTP",
  SELFIE_KTP: "swafoto dengan KTP",
  NPWP_OR_BUSINESS_LICENSE: REQUIRED_DOCUMENT_LABEL.NPWP_OR_BUSINESS_LICENSE,
}

/** "KTP dan swafoto dengan KTP" untuk kalimat. */
export function joinDocuments(missing: readonly RequiredDocument[]): string {
  const names = missing.map((key) => REQUIRED_DOCUMENT_IN_SENTENCE[key])
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} dan ${names.at(-1)}`
}

/** Daftar dokumen tanpa berkasnya: pemilik tidak mendapat signed URL (bucket privat, D80). */
export function DocumentList({ documents, label }: { documents: readonly KycDocument[]; label: string }) {
  if (documents.length === 0) return null
  return (
    <ul aria-label={label} className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
      {documents.map((doc) => (
        <li key={doc.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm font-semibold">{KYC_DOCUMENT_LABEL[doc.document_type]}</span>
            <span className="text-sm text-muted-foreground">Diunggah {formatTanggalJam(doc.uploaded_at)}</span>
            {doc.note && <span className="text-sm break-words">Catatan admin: {doc.note}</span>}
          </div>
          <EnumBadge meta={KYC_DOCUMENT_STATUS_META[doc.status]} />
        </li>
      ))}
    </ul>
  )
}

/** Ringkasan data usaha yang diajukan, supaya pemohon tahu apa yang sedang diperiksa. */
export function BusinessSummary({ provider }: { provider: ProviderDetail }) {
  const rows: [string, string][] = [
    ["Tipe usaha", PROVIDER_TYPE_OWNER_LABEL[provider.provider_type]],
    ["Nama usaha", provider.business_name ?? "Memakai namamu"],
    ["Radius layanan", provider.service_radius_km === null ? "Belum diisi" : `${formatRadiusInput(provider.service_radius_km)} km`],
  ]
  return (
    <dl className="grid gap-x-6 gap-y-3 rounded-lg bg-muted p-4 sm:grid-cols-3">
      {rows.map(([term, value]) => (
        <div key={term} className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-sm text-muted-foreground">{term}</dt>
          <dd className="text-sm font-semibold break-words">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * PENDING: konfirmasi pendaftaran terkirim (DS 10, langkah penting punya tampilan sendiri). Usulan D436: langkah
 * berikutnya dan jalan keluar dari halaman. Tanpa perkiraan lama pemeriksaan, karena register tidak menetapkannya.
 * Putusan admin dikirim lewat email dan notifikasi di aplikasi (recordNotificationWithEmail, tipe KYC).
 */
export function PendingStatus({ provider, email }: { provider: ProviderDetail; email: string }) {
  const current = provider.documents.filter((doc) => doc.status === "PENDING")
  return (
    <div className="flex flex-col gap-6">
      <StatusBanner tone="warning" title="Sedang diperiksa admin">
        <p>Pendaftaranmu sudah lengkap dan masuk antrean verifikasi identitas usaha. Kamu tidak perlu melakukan apa-apa sekarang.</p>
      </StatusBanner>
      <section className="flex flex-col gap-3" aria-labelledby="judul-langkah-berikutnya">
        <h2 id="judul-langkah-berikutnya" className="text-h3 font-semibold">
          Langkah berikutnya
        </h2>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm">
          <li>Admin memeriksa data usaha dan dokumenmu.</li>
          <li>
            Hasilnya kami kirim lewat email ke <span className="font-semibold break-words">{email}</span> dan notifikasi di
            Jasana.
          </li>
          <li>Setelah disetujui, kamu bisa membuat jasa dan menerima pesanan.</li>
        </ol>
        <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:gap-4">
          <Button asChild size="lg" className="sm:self-start">
            <Link href="/">Kembali ke beranda</Link>
          </Button>
          <Link href="/cari" className={cn(LINK_CLASS, "self-center py-3 text-sm sm:self-auto")}>
            Jelajahi jasa
          </Link>
        </div>
      </section>
      <BusinessSummary provider={provider} />
      <section className="flex flex-col gap-3" aria-labelledby="judul-dokumen-terkirim">
        <h2 id="judul-dokumen-terkirim" className="text-h3 font-semibold">
          Dokumen yang dikirim
        </h2>
        <DocumentList documents={current} label="Dokumen yang dikirim" />
      </section>
    </div>
  )
}

/** REJECTED: alasan, dokumen putaran yang ditolak, dan cara memperbaikinya (apply ulang, unggah ulang). */
export function RejectedStatus({ provider, onFix }: { provider: ProviderDetail; onFix: () => void }) {
  const rejected = rejectedDocuments(provider.documents)
  const needsBusinessDoc = provider.provider_type === "BUSINESS"
  return (
    <div className="flex flex-col gap-6">
      <StatusBanner tone="destructive" title="Pendaftaran ditolak">
        {provider.rejection_reason ? (
          <p className="break-words">Alasan dari admin: {provider.rejection_reason}</p>
        ) : (
          <p>Admin tidak menuliskan alasannya.</p>
        )}
      </StatusBanner>

      <section className="flex flex-col gap-3" aria-labelledby="judul-cara-memperbaiki">
        <h2 id="judul-cara-memperbaiki" className="text-h3 font-semibold">
          Cara memperbaiki
        </h2>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm">
          <li>Baca alasan penolakan dan catatan admin di tiap dokumen.</li>
          <li>Periksa lagi data usahamu, lalu simpan.</li>
          <li>
            Unggah ulang KTP dan swafoto dengan KTP{needsBusinessDoc ? ", serta NPWP atau izin usaha" : ""}. Dokumen yang ditolak
            tidak ikut dikirim lagi.
          </li>
        </ol>
        <Button icon={ACTION_ICON.ubah} className="self-start" onClick={onFix}>
          Perbaiki pendaftaran
        </Button>
      </section>

      {rejected.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="judul-dokumen-ditolak">
          <h2 id="judul-dokumen-ditolak" className="text-h3 font-semibold">
            Dokumen yang ditolak
          </h2>
          <DocumentList documents={rejected} label="Dokumen yang ditolak" />
        </section>
      )}
    </div>
  )
}

export function SuspendedStatus() {
  return (
    <StatusBanner tone="destructive" title="Usahamu sedang ditangguhkan">
      <p>Selama ditangguhkan, jasamu tidak tampil dan pesanan baru tidak bisa diterima. Keputusan ini diambil admin.</p>
    </StatusBanner>
  )
}

/**
 * Kartu ringkas di /usaha untuk usaha yang belum VERIFIED (usulan D351), menggantikan EmptyState lama.
 * Isinya sama dengan /usaha/daftar, hanya ringkas, dengan satu tautan ke sana.
 */
export function RegistrationSummary({ provider }: { provider: ProviderDetail }) {
  switch (provider.verification_status) {
    case "DRAFT":
      return (
        <StatusBanner tone="info" title="Pendaftaranmu belum selesai">
          <p>
            {provider.missing_documents.length > 0
              ? `Unggah ${joinDocuments(provider.missing_documents)} supaya pendaftaranmu bisa diperiksa admin.`
              : "Lengkapi pendaftaranmu supaya bisa diperiksa admin."}
          </p>
          <Button asChild size="md">
            <Link href="/usaha/daftar">Lanjutkan pendaftaran</Link>
          </Button>
        </StatusBanner>
      )
    case "PENDING":
      return (
        <StatusBanner tone="warning" title="Sedang diperiksa admin">
          <p>Pesanan dari pelanggan bisa diterima setelah admin memverifikasi usahamu.</p>
          <Button asChild size="md" variant="outline">
            <Link href="/usaha/daftar">Lihat pendaftaran</Link>
          </Button>
        </StatusBanner>
      )
    case "REJECTED":
      return (
        <StatusBanner tone="destructive" title="Pendaftaran ditolak">
          {provider.rejection_reason && <p className="break-words">Alasan dari admin: {provider.rejection_reason}</p>}
          <Button asChild size="md">
            <Link href="/usaha/daftar">
              <ACTION_ICON.ubah aria-hidden />
              Perbaiki pendaftaran
            </Link>
          </Button>
        </StatusBanner>
      )
    case "SUSPENDED":
      return <SuspendedStatus />
    case "VERIFIED":
      return null
  }
}
