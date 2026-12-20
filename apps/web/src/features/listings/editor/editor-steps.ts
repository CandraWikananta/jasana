import type { OwnerListing } from "@/types/api/listing"
import type { ProviderType } from "@/types/api/provider"
import type { EditorSection, PublishRule } from "./publish-rules"

// Langkah editor jasa (usulan D437, R5). Seluruh bagian tetap terpasang di halaman; langkah hanya menentukan bagian
// mana yang tampil, jadi isian yang belum disimpan tidak hilang saat pindah langkah. Tanpa perubahan backend:
// setiap bagian tetap punya endpoint dan tombol Simpan sendiri.

export type EditorStep = "info" | "pilihan" | "foto" | "pekerja" | "tayang"

export const STEP_LABEL: Record<EditorStep, string> = {
  info: "Info jasa",
  pilihan: "Pilihan dan harga",
  foto: "Foto dan FAQ",
  pekerja: "Pekerja",
  tayang: "Tayangkan",
}

/** Bagian editor per langkah. Tayangkan tidak punya isian yang bisa belum disimpan. */
export const STEP_SECTIONS: Record<EditorStep, EditorSection[]> = {
  info: ["info"],
  pilihan: ["pilihan"],
  foto: ["foto", "faq"],
  pekerja: ["pekerja"],
  tayang: [],
}

/** Langkah tempat sebuah bagian berada, untuk tombol "Buka" di daftar syarat tayang. */
export function stepOf(section: EditorSection): EditorStep {
  return section === "faq" ? "foto" : section
}

/** Pekerja hanya untuk usaha dengan pekerja: perorangan selalu terpetakan sebagai dirinya sendiri (D33). */
export function editorSteps(providerType: ProviderType): EditorStep[] {
  return providerType === "BUSINESS" ? ["info", "pilihan", "foto", "pekerja", "tayang"] : ["info", "pilihan", "foto", "tayang"]
}

const met = (rules: readonly PublishRule[], id: PublishRule["id"]) => rules.find((rule) => rule.id === id)?.met ?? false

/** Langkah yang isinya sudah lengkap. Foto dan FAQ opsional, jadi "lengkap" berarti sudah ada isinya. */
export function stepDone(step: EditorStep, listing: OwnerListing, rules: readonly PublishRule[]): boolean {
  switch (step) {
    case "info":
      return met(rules, "spec")
    case "pilihan":
      return met(rules, "options")
    case "foto":
      return listing.photos.length > 0 || listing.faqs.length > 0
    case "pekerja":
      return listing.workers.length > 0
    case "tayang":
      return listing.status === "ACTIVE"
  }
}

/**
 * Langkah saat editor dibuka. Jasa yang tayang atau ditangguhkan dibuka di Info jasa. Draf dan jasa nonaktif dibuka
 * di langkah wajib pertama yang belum lengkap (Foto dan FAQ opsional, jadi dilewati), atau Tayangkan kalau semua
 * syarat sudah terpenuhi.
 */
export function initialStep(steps: readonly EditorStep[], listing: OwnerListing, rules: readonly PublishRule[]): EditorStep {
  if (listing.status === "ACTIVE" || listing.status === "SUSPENDED") return steps[0]!
  return steps.find((step) => step !== "foto" && step !== "tayang" && !stepDone(step, listing, rules)) ?? "tayang"
}
