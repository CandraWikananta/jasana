// Deretan ListingCard (usulan D412, dipakai juga di profil penyedia, usulan D431). Di HP satu baris kartu yang
// digeser mendatar (kartu 80% lebar supaya kartu berikutnya terlihat sebagai petunjuk geser); mulai sm grid
// 2 kolom, mulai lg 4. Padding vertikal memberi ruang untuk naik 2 px dan bayangan hover D404, yang kalau tidak
// terpotong oleh overflow-x.
export const LISTING_ROW =
  "-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 py-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4"
export const LISTING_ROW_ITEM = "grid w-4/5 shrink-0 snap-start sm:w-auto"
