// Tautan DS 6.4: --brand-strong bergaris bawah berjarak 3 px, hover --brand-subtle-foreground.
export const LINK_CLASS =
  "font-semibold text-brand-strong underline underline-offset-3 hover:text-brand-subtle-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"

/** Tautan berdiri sendiri: area sentuh 48 px (cukup untuk area pekerja) tanpa mengubah jarak baris. Bukan untuk tautan di tengah kalimat. */
export const LINK_TOUCH = "relative -my-3.5 inline-block py-3.5"
