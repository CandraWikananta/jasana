import type { MyListingsParams, SearchListingsParams } from "@/types/api/listing"

// Satu-satunya pembuat kunci query (PRD Frontend 7.3). Awalan yang sama dipakai untuk invalidasi.
export const qk = {
  me: ["me"] as const,
  sessions: ["sessions"] as const,
  addresses: ["addresses"] as const,
  /** Daftar wilayah satu provinsi dari /wilayah/<kode>.json (usulan D427). */
  regions: (provinceCode: string | null) => ["regions", provinceCode] as const,
  /** Titipan isian formulir pesan selama menambah alamat (usulan D429). Bukan data server. */
  orderDraft: (listingId: string) => ["order-draft", listingId] as const,
  orders: {
    all: ["orders"] as const,
    lists: ["orders", "list"] as const,
    list: (filter: Record<string, unknown>) => ["orders", "list", filter] as const,
    detail: (id: string) => ["orders", "detail", id] as const,
    messages: (id: string) => ["orders", "messages", id] as const,
    history: (id: string) => ["orders", "history", id] as const,
    /** Kode verifikasi client (D60): tidak pernah disimpan setelah halaman ditinggal (Matriks 2.7). */
    verification: (id: string) => ["orders", "verification", id] as const,
    /** Kunci mutasi aksi pada satu order, untuk membedakan perubahan milik tab ini (usulan D284). */
    action: (id: string) => ["orders", "action", id] as const,
    /** Penerima tawaran Available Now (D301), khusus pemilik. */
    offers: (id: string) => ["orders", "offers", id] as const,
  },
  /** GET /providers/me: pendaftaran dan profil usaha milik penampil, termasuk dokumennya (W4a). */
  providerMe: ["provider", "me"] as const,
  /** Pekerja ACTIVE usaha milik penampil, untuk dialog Terima dan pendamping. */
  providerWorkers: ["provider", "workers"] as const,
  /**
   * Seluruh pekerja dan pelamar untuk Kelola pekerja (W4c). Berawalan `providerWorkers`, jadi invalidasi
   * awalan itu ikut menyegarkan daftar ACTIVE di editor jasa dan dialog penugasan.
   */
  providerWorkersAll: ["provider", "workers", "all"] as const,
  /** Pelamar (PENDING) untuk lencana menu Pekerja (usulan D396). Berawalan `providerWorkers`, ikut segar setelah terima atau tolak. */
  providerWorkersPending: ["provider", "workers", "pending"] as const,
  /** Usulan taksonomi milik usaha sendiri (/usaha/usulan, W4c). `taxonomyMine.all` awalan seluruh halaman. */
  taxonomyMine: {
    all: ["taxonomy", "mine"] as const,
    page: (page: number) => ["taxonomy", "mine", page] as const,
  },
  /** Detail komplain beserta signed URL bukti (10 menit), jadi tidak disimpan lama. */
  disputes: { detail: (id: string) => ["disputes", "detail", id] as const },
  worker: {
    /** Awalan seluruh daftar GET /orders?as=worker; event socket menginvalidasi awalan ini. */
    orders: ["worker", "orders"] as const,
    ordersList: (filter: Record<string, unknown>) => ["worker", "orders", filter] as const,
    /** GET /workers/me: keanggotaan, toggle ketersediaan, dan jasa yang dipetakan. */
    me: ["worker", "me"] as const,
  },
  /** Saldo usaha. Juga awalan riwayat saldo dan pencairan, jadi satu invalidasi menyegarkan semuanya. */
  wallet: ["wallet"] as const,
  walletTransactions: (page: number) => ["wallet", "transactions", page] as const,
  withdrawals: (page: number) => ["wallet", "withdrawals", page] as const,
  /** GET /settings, parameter publik (usulan D332). */
  publicSettings: ["settings", "public"] as const,
  notifications: ["notifications"] as const,
  notificationsUnread: ["notifications", "unread"] as const,
  notificationsList: (filter: string, page: number) => ["notifications", "list", filter, page] as const,
  listings: {
    all: ["listings"] as const,
    search: (params: SearchListingsParams) => ["listings", "search", params] as const,
    detail: (id: string) => ["listings", "detail", id] as const,
    card: (id: string) => ["listings", "card", id] as const,
    /** Jasa milik usaha penampil (W4b). Awalan ini menyegarkan daftar dan detail sekaligus setelah tulis. */
    mine: ["listings", "mine"] as const,
    mineList: (params: MyListingsParams) => ["listings", "mine", "list", params] as const,
    mineDetail: (id: string) => ["listings", "mine", "detail", id] as const,
  },
  chat: {
    /** Daftar percakapan akun; id pengguna ditambahkan di hook-nya. */
    sessions: ["chat", "sessions"] as const,
    messages: (scope: "guest" | "account", sessionId: string | null) => ["chat", "messages", scope, sessionId] as const,
  },
  /** Antrean admin (W7a). Awalan `admin` menyegarkan seluruh antrean dan ringkasan sekaligus setelah putusan. */
  admin: {
    all: ["admin"] as const,
    count: (queue: string, status: string | null) => ["admin", "count", queue, status] as const,
    disputes: (status: string | null, page: number) => ["admin", "disputes", status, page] as const,
    withdrawals: (status: string | null, page: number) => ["admin", "withdrawals", status, page] as const,
    refunds: (status: string | null, page: number) => ["admin", "refunds", status, page] as const,
    applications: (status: string, page: number) => ["admin", "applications", status, page] as const,
    /** Detail berisi signed URL dokumen e-KYC, jadi tidak disimpan setelah Sheet ditutup. */
    application: (id: string) => ["admin", "application", id] as const,
    typeUpgrades: (page: number) => ["admin", "type-upgrades", page] as const,
    /** Pohon katalog lengkap termasuk yang nonaktif (W7b). */
    catalog: ["admin", "catalog"] as const,
    taxonomy: (status: string | null, type: string | null, page: number) => ["admin", "taxonomy", status, type, page] as const,
    reviews: (visible: boolean | null, listingId: string | null, page: number) => ["admin", "reviews", visible, listingId, page] as const,
    /** Laporan per jenis dan periode WITA; ringkasan /admin memakai kunci yang sama untuk bulan berjalan. */
    report: (kind: string, from: string, to: string, page: number) => ["admin", "report", kind, from, to, page] as const,
    settings: ["admin", "settings"] as const,
  },
  categories: ["categories"] as const,
  subcategories: (categoryId: string) => ["categories", categoryId, "subcategories"] as const,
  attributes: (subcategoryId: string) => ["subcategories", subcategoryId, "attributes"] as const,
}
