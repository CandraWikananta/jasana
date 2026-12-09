import { NotFoundView } from "@/components/shared/not-found-view"

// Isi sama dengan not-found.tsx di [id] (soft-404 cadangan D228).
export default function PenyediaMissing() {
  return (
    <div className="mx-auto max-w-6xl px-4 md:px-6">
      <NotFoundView title="Penyedia tidak ditemukan" description="Penyedia ini tidak ada, atau belum terverifikasi." />
    </div>
  )
}
