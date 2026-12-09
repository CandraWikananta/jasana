/**
 * Usulan D393 (H151, H188). Di bawah sm dialog dan sheet bertanda `data-toast-top` menempel di bawah atau
 * selebar layar, dan tombolnya ada di bagian bawah. Selama salah satunya terbuka, toast pindah ke atas tengah.
 * Titik hentinya sama dengan titik henti dialog menjadi sheet (`max-sm`).
 */
export const TOAST_TOP_NARROW = "(max-width: 639.98px)"
export const TOAST_TOP_SELECTOR = '[data-toast-top][data-state="open"]'

export type ToastPosition = "bottom-right" | "top-center"

export function toastPlacement(modalOpenOnNarrow: boolean): ToastPosition {
  return modalOpenOnNarrow ? "top-center" : "bottom-right"
}
