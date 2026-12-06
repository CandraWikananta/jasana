/**
 * Toast tawaran di area lain (H193, usulan D374). Di area pekerja tawaran sudah terlihat di beranda dan judul
 * tab (OfferTitleSync), jadi toast hanya mengganggu. Di HP toast menutupi dialog atau sheet bawah yang sedang
 * terbuka (H151, H188), jadi dilewati; angka lonceng tetap naik lewat notifikasi.
 */
export function shouldToastOffer(pathname: string, narrow: boolean, modalOpen: boolean): boolean {
  if (pathname === "/pekerja" || pathname.startsWith("/pekerja/")) return false
  return !(narrow && modalOpen)
}

/** Payload `order:offer` ke room user pekerja membawa jarak; versi room provider membawa jumlah penerima. */
export function isWorkerOffer(payload: object): boolean {
  return "distance_meters" in payload
}
