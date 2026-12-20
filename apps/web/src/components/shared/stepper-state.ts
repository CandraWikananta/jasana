// Turunan state Stepper (usulan D433), dipisah supaya bisa diuji tanpa DOM.

export interface StepItem {
  id: string
  label: string
}

export type StepState = "done" | "active" | "upcoming"

/** Aktif menang atas selesai: langkah yang sedang dibuka selalu "active", walau isinya sudah lengkap. */
export function stepState(index: number, current: number, done: boolean): StepState {
  if (index === current) return "active"
  return done ? "done" : "upcoming"
}

/** "Langkah 2 dari 4: Dokumen", keterangan di bawah stepper dan teks untuk pembaca layar. */
export function stepCaption(steps: readonly StepItem[], current: number): string {
  const step = steps[current]
  return step ? `Langkah ${current + 1} dari ${steps.length}: ${step.label}` : ""
}
