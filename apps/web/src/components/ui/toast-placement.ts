/**
 * Usulan D393 (H151, H188). Di bawah sm dialog dan sheet bertanda `data-toast-top` menempel di bawah atau
 * selebar layar, dan tombolnya ada di bagian bawah. Selama salah satunya terbuka, toast pindah ke atas tengah.
 * Titik hentinya sama dengan titik henti dialog menjadi sheet (`max-sm`).
 */
export const TOAST_TOP_NARROW = "(max-width: 639.98px)"
export const TOAST_TOP_SELECTOR = '[data-toast-top][data-state="open"]'

/**
 * Usulan D428: mulai md toast di kanan atas, di bawah header, karena kanan bawah milik tombol dan panel Asisten.
 * Titik hentinya sama dengan titik henti --toast-offset-* di globals.css.
 */
export const TOAST_DESKTOP = "(min-width: 48rem)"

export type ToastPosition = "bottom-right" | "top-center" | "top-right"

export function toastPlacement({ desktop, narrowModal }: { desktop: boolean; narrowModal: boolean }): ToastPosition {
  if (desktop) return "top-right"
  return narrowModal ? "top-center" : "bottom-right"
}
