# PRD Backend: Jasana

**Platform Marketplace Jasa On-Demand Berbasis Web yang Terintegrasi dengan Kecerdasan Buatan**

| | |
|---|---|
| Versi | 2.45 |
| Penyusun | I Nyoman Gede Candra Wikananta (2305551065) |
| Program Studi | Teknologi Informasi, Universitas Udayana |
| Bidang Keahlian | Sistem Informasi |
| Pembimbing 1 | Dr. Ir. Ni Kadek Ayu Wirdiani, S.T., M.T., IPU |
| Pembimbing 2 | Dr. Ir. Anak Agung Kompiang Oka Sudana, S.Kom., M.T., IPM |
| Tanggal | 17 November 2026 |
| Cakupan dokumen | **Backend saja** (Express.js REST API, basis data, integrasi eksternal, cron). Frontend dan UI/UX di luar cakupan dokumen ini |

**Dokumen rujukan:** `Keputusan-Desain-Sistem.md` (register keputusan D1 sampai D128, versi 2.21), `State-Machine-Order.md` (artefak desain 3), `skema-database-final.dbml` (35 tabel, 35 enum), `schema.prisma`, `migration-constraints.sql`, `Panduan-Struktur-Database.md`.

**Catatan versi.** Dokumen ini menggantikan PRD versi 1.x sepenuhnya, bukan merevisinya. Implementasi dimulai ulang dari nol mengikuti milestone di Bagian 9. Perubahan terbesar sejak versi 1.x adalah masuknya entitas tenaga kerja (D31 sampai D53) atas arahan Pembimbing 1, yang memindahkan pelaksanaan order dari akun provider ke pekerja.

---

## Daftar Isi

1. [Overview dan Objectives](#1-overview-dan-objectives)
2. [System Architecture dan Tech Stack](#2-system-architecture-dan-tech-stack)
3. [Data Models dan Schema](#3-data-models-dan-schema)
4. [API Endpoints dan Contracts](#4-api-endpoints-dan-contracts)
5. [Security dan Compliance](#5-security-dan-compliance)
6. [Non-Functional Requirements](#6-non-functional-requirements)
7. [Background Jobs dan Real-Time](#7-background-jobs-dan-real-time)
8. [Strategi Pengujian](#8-strategi-pengujian)
9. [Milestone Implementasi](#9-milestone-implementasi)
10. [Pertanyaan Terbuka](#10-pertanyaan-terbuka)

---

## 1. Overview dan Objectives

### 1.1 Konteks

Jasana adalah marketplace jasa fisik multi-kategori dengan model *direct browse-and-book*. Backend bertanggung jawab atas seluruh logika bisnis: katalog dinamis berharga bertingkat, penugasan tenaga kerja, siklus hidup order, escrow dana, validasi kehadiran, dan orkestrasi chatbot.

Backend berdiri sebagai REST API tunggal (Express.js) yang dikonsumsi satu aplikasi frontend Next.js untuk **empat aktor** (client, provider, pekerja, admin), ditambah dua jalur masuk non-pengguna: webhook Xendit dan scheduler internal.

**Empat aktor, tapi hanya dua nilai role.** Ini konsekuensi konsep dual-role dan perlu dipahami sejak awal karena menentukan seluruh desain otorisasi:

| Aktor | Cara sistem mengenalinya |
|---|---|
| Client | Setiap user yang login |
| Provider | Punya `provider_profiles` berstatus `VERIFIED` (D4) |
| Pekerja | Punya `provider_workers` berstatus `ACTIVE` (D35) |
| Admin | `users.role = 'ADMIN'` |

### 1.2 Tujuan Backend

| # | Tujuan | Deskripsi |
|---|---|---|
| O1 | **Katalog dinamis tanpa migrasi** | Penambahan kategori dan sub-kategori jasa baru beserta atribut spesifiknya tidak boleh mengubah struktur basis data. Sejak D72, atribut juga menentukan harga, sehingga satu struktur yang sama menampung model harga yang berbeda antar jasa |
| O2 | **Siklus order yang tidak bisa menyimpang** | Seluruh perubahan status order melewati satu pintu (`transitionOrder()`) dengan validasi transisi, validasi aktor, validasi identitas pelaksana, guard, audit trail, dan efek samping dalam satu transaksi |
| O3 | **Integritas dana yang bisa dibuktikan** | Ledger append-only, saldo sebagai cache yang selalu bisa direkonsiliasi, webhook idempotent, dan constraint basis data sebagai pertahanan terakhir |
| O4 | **Validasi kehadiran dua lapis** | Perhitungan jarak Haversine di sisi server dengan radius toleransi 100 meter, ditambah kode verifikasi 6 digit yang hanya dipegang client |
| O5 | **Penugasan tenaga kerja yang tidak bisa bentrok** | Satu pekerja tidak boleh terikat dua pekerjaan sekaligus, dan jadwal yang tumpang tindih ditolak sebelum order diterima |
| O6 | **Orkestrasi LLM yang terukur** | Setiap pemanggilan Gemini menghasilkan intent terstruktur yang direkam beserta confidence dan latensi, sebagai data pengukuran Bab IV |
| O7 | **Performa dan stabilitas teruji** | Endpoint kritikal (pencarian listing, webhook pembayaran) memenuhi target latensi dan error rate pada pengujian beban |

### 1.3 Definisi Keberhasilan

| Tujuan | Metrik | Cara verifikasi |
|---|---|---|
| O1 | 0 perubahan skema saat menambah sub-kategori, atribut, dan opsi berbayar baru | Skenario admin menambah sub-kategori lengkap dengan atribut OPTION berbayar, lalu provider membuat listing dan client memesan dengan opsi itu |
| O1 | Rentang 2 sampai 6 atribut pada 12 sub-kategori contoh, tanpa kolom tambahan | Tabel rekap Lampiran B `Keputusan-Desain-Sistem.md` |
| O2 | 100% transisi ilegal ditolak | Sekitar 85 test case state machine |
| O3 | Kueri rekonsiliasi V1 mengembalikan 0 baris | Dijalankan setelah seeding dan setelah seluruh pengujian |
| O3 | Webhook duplikat menghasilkan tepat 1 `ESCROW_HOLD` | Kirim payload `invoice.paid` yang sama dua kali |
| O3 | Harga hasil hitung server tidak bisa dipengaruhi client | Kirim `total_amount` palsu lewat API, harus diabaikan |
| O4 | Check-in di luar radius ditolak, kode salah 5 kali memicu lockout | Black Box dengan koordinat dan kode yang disiapkan |
| O5 | Kueri verifikasi V5 mengembalikan 0 baris | Dijalankan setelah skenario order paralel |
| O5 | Dua klaim bersamaan menghasilkan tepat 1 pemenang | Integration test dua request paralel |
| O6 | Akurasi intent extraction >= 80% (D85) | 30 sampai 50 skenario percakapan berlabel |
| O7 | Target beban normal pada Bagian 6 terpenuhi, batas kemampuan sistem tercatat lewat stress testing (D85) | k6 |
| UAT | Persentase kelayakan minimal kategori Layak (di atas 60 persen) pada setiap aspek dan setiap aktor (D85) | Kuesioner Likert, 30 responden |

### 1.4 Non-Goals

Yang secara sadar **tidak** dibangun di backend:

- Pembayaran tunai dan rekonsiliasi manual
- Model broadcast order ke banyak penyedia, dan model tawar-menawar (quotation)
- **Percakapan pra-order** antara client dan penyedia, dan pesan bebas antar pengguna di luar konteks order (D78, D79). Pesan **di dalam** order termasuk cakupan
- Verifikasi e-KYC otomatis ke sumber data kependudukan
- Verifikasi identitas pekerja oleh platform. Pekerja divalidasi pemilik usaha (D34)
- Resolusi dispute otomatis tanpa admin
- Push notification ke perangkat (FCM) dan Web Push
- Pencatatan seluruh kru yang hadir di lokasi. Sistem mencatat satu penanggung jawab, pendamping hanya diblokir ketersediaannya (D68, D69)
- Order multi-kunjungan dan penyerahan hasil digital bertahap (D75)
- Dompet dan penggajian pekerja. Uang berhenti di usaha (D48)
- Opsi kustom bebas dan sub-kategori buatan provider tanpa persetujuan admin. Penambahan taksonomi selalu lewat usulan ke admin (D74, D81, D82)
- Pemodelan biaya metode pembayaran dari payment gateway dan analisis kelayakan bisnis. Biaya itu diasumsikan ditanggung platform dari komisi (D83)
- Multi-currency
- Microservices, message queue, dan multi-region deployment

---

## 2. System Architecture dan Tech Stack

### 2.1 Pola Arsitektur

Three-tier: frontend, backend REST API, basis data. Backend berbentuk **modular monolith** di dalam monorepo. Alasan: cakupan penelitian tetap, dikerjakan satu orang, dan pemisahan deployment tidak memberi manfaat yang sebanding dengan biayanya. Modularitas dijaga lewat batas folder per domain, bukan lewat proses terpisah.

```
Client / Provider / Pekerja / Admin
        |
        v
  Next.js Frontend  --------------------> OpenStreetMap (tile peta, langsung)
        |  REST (JSON)  +  WebSocket
        v
  Express.js API  <----- webhook ------  Xendit (Invoice, Refund, Payout)
   |  |  |  |  |
   |  |  |  |  +--> SMTP pihak ketiga (notifikasi email, verifikasi akun)
   |  |  |  +-----> Gemini API (structured output)
   |  |  +--------> Supabase Storage (dokumen e-KYC, foto listing, bukti dispute)
   |  +-----------> node-cron (SLA sweep, settlement sweep, presence, email retry)
   v
  PostgreSQL (Supabase) via Prisma ORM
```

### 2.2 Tech Stack

| Lapisan | Pilihan | Alasan |
|---|---|---|
| Runtime | Node.js 20 LTS | Dukungan `crypto.randomInt` dan Prisma stabil |
| Framework | Express.js + TypeScript | Efisiensi sumber daya untuk beban RESTful API (Hadinata & Stianingsih, 2024) |
| ORM | Prisma 6.19.3, **versinya dipin** | Tipe hasil generate dipakai bersama frontend lewat monorepo. Tag `latest` saat ini menunjuk ke release candidate, jadi tanpa pin project akan terpasang RC |
| Basis data | PostgreSQL 15 (Supabase) | JSONB dan index GIN dibutuhkan Hybrid Approach. Partial unique index dibutuhkan kunci in-flight dan eksklusivitas keanggotaan |
| Real-time | Socket.IO | Status order, tawaran Available Now, presence pekerja, pesan dalam order |
| Scheduler | node-cron | Sweep deadline SLA, settlement, presence, dan percobaan ulang email |
| Payment | Xendit (Invoice, Refund, Payout API) | Escrow di lapisan aplikasi |
| LLM | Gemini API | Arahan Pembimbing 1 |
| Email | Layanan SMTP pihak ketiga dengan kuota gratis | **Jangan** memakai akun Gmail pribadi lewat SMTP, deliverability-nya buruk dan gampang diblokir saat pengujian beban |
| Object storage | Supabase Storage | Dokumen e-KYC (private) dan foto listing (public) |
| Validasi input | Zod | Skema validasi sekaligus sumber tipe TypeScript |
| Autentikasi | JWT (`jsonwebtoken`) + bcrypt + refresh token dengan rotasi | |
| Logging | Pino | JSON terstruktur, ringan |
| Pengujian | Vitest (unit dan integrasi), Supertest, k6 (stress) | |

**Catatan caching.** Sistem ini **tidak memakai Redis**. Beban penelitian tidak menuntut distributed cache, dan menambah komponen berarti menambah titik kegagalan sekaligus materi yang harus dipertahankan di sidang. Konsekuensinya:

- Rate limiting memakai `express-rate-limit` dengan penyimpanan in-memory, dan karena API berjalan sebagai satu instance, hitungannya tetap akurat
- Daftar sub-kategori aktif untuk system prompt Gemini di-cache di memori proses dengan TTL 5 menit, di-invalidasi saat admin mengubah katalog
- Kalau nanti dibutuhkan lebih dari satu instance, rate limiting dan cache tersebut wajib dipindah ke store bersama. Ini ditulis sebagai batasan, bukan celah yang tidak disadari

### 2.3 Struktur Repository

```
jasana/
├── apps/
│   ├── web/                    # Next.js (di luar cakupan dokumen ini)
│   └── api/                    # Express.js
│       ├── src/
│       │   ├── config/         # env loader, konstanta
│       │   ├── middlewares/    # auth, rbac, emailVerified, validate,
│       │   │                   # rateLimit, errorHandler
│       │   ├── modules/
│       │   │   ├── auth/       # login, refresh, verifikasi email, reset password
│       │   │   ├── users/      # profil, alamat, ganti email
│       │   │   ├── providers/  # profil usaha, e-KYC, perubahan tipe
│       │   │   ├── workers/    # lamaran, keanggotaan, pemetaan, ketersediaan
│       │   │   ├── catalog/    # kategori, sub-kategori, atribut, usulan taksonomi
│       │   │   ├── listings/   # CRUD listing, harga opsi, foto, FAQ
│       │   │   ├── orders/     # transisi, penugasan, kru, check-in, pesan
│       │   │   ├── payments/   # invoice, refund
│       │   │   ├── webhooks/
│       │   │   ├── wallets/    # ledger, withdrawal
│       │   │   ├── disputes/
│       │   │   ├── reviews/
│       │   │   ├── chatbot/
│       │   │   ├── notifications/
│       │   │   └── admin/      # dashboard, laporan, settings
│       │   ├── jobs/           # cron
│       │   ├── realtime/       # Socket.IO
│       │   ├── lib/            # haversine, crypto, xendit, gemini, mailer, supabase
│       │   └── server.ts
│       └── tests/
├── packages/
│   ├── database/prisma/        # schema.prisma + migrations
│   └── shared/                 # tipe bersama, order-state-machine.ts
└── package.json
```

Setiap modul berisi `*.routes.ts`, `*.controller.ts`, `*.service.ts`, `*.schema.ts` (Zod). Aturan yang mengikat: **controller tidak boleh menyentuh Prisma**, dan **service tidak boleh menyentuh objek `req`/`res`**. Logika bisnis seluruhnya di service supaya bisa diuji tanpa HTTP.

### 2.4 Lingkungan

| Lingkungan | Basis data | Xendit | Keterangan |
|---|---|---|---|
| Local | Supabase project dev | Test mode | Webhook diteruskan lewat ngrok |
| Staging / demo | Supabase project dev | Test mode | Dipakai untuk UAT responden |
| Pengujian beban | PostgreSQL lokal untuk data massal, Supabase project dev untuk data simulasi ukuran sedang | Test mode (webhook di-mock) | Data massal `seed:simulasi --bulk` hanya di basis data lokal (usulan D207). Lihat `docs/Data-Simulasi.md` |

**Koneksi ke Supabase (D414, D432).** Runtime memakai pooler mode transaksi (port 6543): `DATABASE_URL` wajib memuat `?pgbouncer=true&connection_limit=10&pool_timeout=20`. `pgbouncer=true` diperlukan karena mode transaksi tidak mendukung prepared statement, dan batas 10 koneksi membuat permintaan berlebih mengantre, bukan ditolak. Perintah `prisma migrate` dan `studio` memakai `MIGRATE_DATABASE_URL` (mode sesi atau koneksi langsung, port 5432) lewat `packages/database/scripts/with-migrate-url.mjs`; nilai di shell menang atas `.env`. Mode sesi tidak dipakai untuk runtime karena batas 15 kliennya habis oleh koneksi yatim setiap kali `tsx watch` me-restart API di Windows. Batas koneksi ikut dilaporkan sebagai faktor kapasitas di uji beban.

Produksi komersial di luar cakupan penelitian.

---

## 3. Data Models dan Schema

Sumber kebenaran struktur ada di `skema-database-final.dbml` dan `schema.prisma`. Bagian ini merangkum entitas inti, relasi, dan **constraint yang tidak terlihat di skema Prisma** tetapi wajib dijalankan lewat migrasi SQL manual.

### 3.1 Peta Entitas

| Grup | Tabel |
|---|---|
| A. Identitas dan akses | `users`, `user_addresses`, `verification_tokens`, `refresh_tokens`, `provider_profiles`, `kyc_documents` |
| A2. Tenaga kerja | `provider_workers`, `worker_listings` |
| B. Katalog jasa | `categories`, `subcategories`, `subcategory_attributes`, `listings`, `listing_option_prices`, `listing_photos`, `listing_faqs`, `taxonomy_requests` |
| C. Order | `orders`, `order_crew`, `order_offers`, `order_messages`, `order_status_histories`, `order_checkins` |
| D. Pembayaran dan uang | `payments`, `webhook_events`, `wallets`, `wallet_transactions`, `withdrawals`, `refunds` |
| E. Dispute | `disputes`, `dispute_evidences` |
| F. Review | `reviews` |
| G. Chatbot | `chat_sessions`, `chat_messages` |
| H. Sistem | `notifications`, `platform_settings` |

Total **35 tabel dan 35 enum**. Seluruh primary key bertipe UUID, kecuali tabel bervolume tinggi yang bersifat log (`order_status_histories`, `order_messages`, `wallet_transactions`, `chat_messages`, `notifications`) yang memakai `bigserial`, dan `platform_settings` yang memakai `key` sebagai primary key.

### 3.2 Entitas Inti

#### Identitas dan peran

```
users
  id, full_name, email (unique), pending_email, phone (unique),
  password_hash, role (CLIENT | ADMIN), avatar_url, is_active,
  email_verified_at, timestamps

provider_profiles
  id, user_id (unique), provider_type (INDIVIDUAL | BUSINESS),
  requested_provider_type, business_name, bio,
  verification_status (DRAFT | PENDING | VERIFIED | REJECTED | SUSPENDED),
  base_latitude, base_longitude, service_radius_km,
  rating_average, rating_count, completed_orders_count

provider_workers
  id, provider_profile_id, user_id, display_name, photo_url,
  is_owner, membership_status (PENDING | ACTIVE | REJECTED | RESIGNED),
  accepts_assignments, is_available,
  current_latitude, current_longitude, location_updated_at,
  approved_by, approved_at
```

**Aturan yang menentukan seluruh desain otorisasi.** PROVIDER dan WORKER bukan nilai enum `role`. Keduanya didefinisikan lewat keberadaan relasi. Tanpa aturan ini, satu akun tidak bisa menjadi client sekaligus provider, dan seorang pekerja tidak bisa memesan jasa orang lain.

**Lokasi real-time ada di pekerja, bukan di usaha.** Ini perubahan dari rancangan awal (D38). Usaha dengan lima kru punya lima posisi berbeda, dan satu kolom di `provider_profiles` tidak bisa merepresentasikannya. `service_radius_km` tetap di usaha karena itu kebijakan usaha.

**Eksklusivitas keanggotaan.** Satu orang hanya boleh punya satu keanggotaan `ACTIVE`, ditegakkan partial unique index (H23). Jangan menyatakannya sebagai `@@unique([userId])` di Prisma, karena itu akan mengunci orang selamanya dan dia tidak bisa pindah usaha.

**Dua kolom ketersediaan yang sering dikira sama (D39):**

| | `accepts_assignments` | `is_available` |
|---|---|---|
| Artinya | Bersedia turun ke lapangan sama sekali | Sedang online untuk order mendadak |
| Sifatnya | Menetap | Harian, di-toggle pekerja sendiri |
| Dilihat oleh | Penugasan **kedua** mode | Hanya pencocokan Available Now |

Setiap provider wajib punya minimal satu pekerja `ACTIVE` dengan `accepts_assignments = true` (H27).

#### Katalog dan Hybrid Approach

```
categories (1) ──< subcategories (1) ──< subcategory_attributes
                            │
                            ├──< listings.attributes (JSONB, hanya SPEC)
                            └──< listing_option_prices  (nilai OPTION + delta)
```

`subcategory_attributes` mendefinisikan: `attribute_key`, `label`, `data_type` (TEXT, NUMBER, BOOLEAN, SELECT, MULTISELECT, DATE), `attribute_role` (SPEC atau OPTION), `pricing_mode` (NONE, FLAT_PER_OPTION, PER_UNIT), `options`, `unit`, `is_required`, `is_filterable`, `is_active`, `validation_rule`.

**Tiga lapis wewenang (D72):**

| | Admin | Provider | Client |
|---|---|---|---|
| Atribut apa saja yang ada, tipenya, SPEC atau OPTION | menentukan | | |
| Nilai atribut SPEC | | mengisi | membaca |
| Opsi mana yang dilayani dan berapa deltanya | | mencentang dan mengisi | memilih dan membayar |

**Kontrak wajib:** backend memvalidasi `listings.attributes` terhadap definisi setiap kali listing dibuat atau diubah. Atribut wajib yang kosong, tipe data yang tidak cocok, nilai `SELECT` di luar `options`, dan nilai di luar `validation_rule` harus ditolak 422. Tanpa validasi ini JSONB menjadi liar dan fitur filter tidak bisa dipercaya.

**Perubahan definisi oleh admin (D67), empat aturan:**

1. Validasi hanya dijalankan saat **tulis**, tidak pernah saat baca. Listing lama tetap tayang
2. Atribut wajib baru hanya berlaku untuk listing baru. Listing lama ditandai `attributes_need_update` dan dipaksa melengkapi pada kali berikutnya diedit
3. Penghapusan atribut dan option bersifat **soft** lewat `is_active`
4. **Tidak ada backfill otomatis.** Sistem tidak menebak nilai atas nama provider

**`listings.is_available_now` sudah dibuang (D45).** Status online sekarang turunan:

```
Listing bisa dipesan mendadak kalau:
  supports_available_now = true
  DAN punya minimal satu pekerja TERPETAKAN (worker_listings) yang:
      membership_status = ACTIVE
      accepts_assignments = true DAN is_available = true
      presence belum basi
      tidak sedang in-flight
```

Konsekuensinya filter `available_now=true` jadi join ke `worker_listings` dan `provider_workers`, sehingga `idx_worker_geo` **wajib ada sebelum stress testing**.

#### orders

Kolom yang menentukan perilaku sistem:

| Kelompok | Kolom | Catatan |
|---|---|---|
| Identitas | `order_number` | Format `ORD-YYYYMMDD-XXXXXXXX`, delapan karakter heksadesimal acak, unique. Tanggalnya hari kalender **WITA** (D154), bukan UTC, jadi order pukul 00.24 WITA tanggal 17 bernomor `ORD-20261117-...` (sesi 10b). Order lama tidak diubah |
| Pelaksana | `provider_profile_id`, `assigned_worker_id`, `accepted_by` | Usaha yang bertanggung jawab, pekerja penanggung jawab, dan siapa yang menekan tombol terima |
| Snapshot | `snapshot_listing_title`, `snapshot_assignee_name`, `snapshot_attributes`, `snapshot_selected_options`, `snapshot_duration_minutes` | Diambil saat pemesanan. Perubahan harga atau tarif opsi besok tidak boleh mengubah order kemarin |
| Uang | `listing_base_amount`, `options_amount`, `platform_fee`, `total_amount`, `provider_earning`, `platform_fee_refunded` | Dua invariant terpisah, lihat di bawah |
| Lokasi | `service_address` (dari alamat tersimpan disusun lengkap: baris alamat, kecamatan, kota, kode pos, D302), `service_latitude`, `service_longitude`, `location_source`, `location_accuracy_m` | Titik acuan Haversine. `location_accuracy_m` hanya bermakna kalau sumbernya GPS |
| Verifikasi | `verification_code_encrypted`, `verification_attempts`, `verification_expires_at`, `verification_locked_until`, `verified_at` | Kode **dienkripsi AES (reversible)**, bukan di-hash, karena client harus bisa melihatnya berulang kali |
| Deadline | `response_deadline_at`, `payment_deadline_at`, `settlement_due_at` | Disimpan sebagai kolom, bukan timer memori, supaya tahan restart server |

**Rumus nominal order (D28, D73):**

```
listing_base_amount = harga listing saat dipesan          50.000
options_amount      = jumlah seluruh delta opsi          +70.000
--------------------------------------------------------------
total_amount        = listing_base_amount + options_amount 120.000  (dibayar client)
platform_fee        = total_amount * platform_fee_percentage 12.000
provider_earning    = total_amount - platform_fee         108.000
```

**Dua invariant terpisah, dan itu disengaja:**

```sql
total_amount = listing_base_amount + options_amount   -- dari mana angkanya (H53)
total_amount = provider_earning + platform_fee        -- ke mana angkanya pergi (H5)
```

Kalau ada bug, langsung ketahuan sisi mana yang salah tanpa menelusuri keduanya. `options_amount` wajib jadi kolom, bukan sekadar dijumlahkan dari `snapshot_selected_options`, karena CHECK constraint tidak bisa membaca isi JSONB.

Fee tidak dipungut sebagai transaksi terpisah. Saat `ESCROW_HOLD`, yang masuk ke `balance_pending` hanya `provider_earning`, sehingga selisihnya otomatis tertinggal sebagai pendapatan platform di akun Xendit.

#### Ledger dana

```
wallets (cache saldo, milik USAHA)
  balance_available, balance_pending

wallet_transactions (append-only, sumber kebenaran)
  type, amount_available_delta, amount_pending_delta,
  balance_available_after, balance_pending_after
```

Peta delta per tipe transaksi:

| Tipe | `available_delta` | `pending_delta` |
|---|---|---|
| `ESCROW_HOLD` | 0 | `+provider_earning` |
| `ESCROW_RELEASE` | `+provider_earning` | `-provider_earning` |
| `WITHDRAWAL` | `-amount` | 0 |
| `WITHDRAWAL_REVERSAL` | `+amount` | 0 |
| `REFUND_DEDUCTION` | 0 | `-amount` |

**Aturan mutlak:** baris ledger tidak pernah di-UPDATE dan tidak pernah dihapus. Koreksi dilakukan dengan baris `ADJUSTMENT` berlawanan arah. Invariant yang diuji otomatis:

```sql
SUM(amount_available_delta) = wallets.balance_available
SUM(amount_pending_delta)   = wallets.balance_pending
```

**Modul uang tidak tersentuh penambahan tenaga kerja.** Wallet tetap milik usaha (D48), rating tetap milik usaha (D49), pekerja tidak punya dompet, dan penggajian di luar cakupan. Yang berubah hanya siapa yang menekan tombol, bukan ke mana uang bergerak.

#### webhook_events

Kunci idempotency. `event_id` **disusun sendiri** sebagai kunci komposit (`invoice:<id>:<status>`, `payout:<id>:<status>`) karena Xendit tidak menyediakan header webhook id, sementara Xendit melakukan retry sampai 6 kali dengan exponential backoff. Tabel ini sengaja **tanpa foreign key** supaya log selalu bisa masuk walaupun referensinya belum ada.

#### order_messages dan listing_faqs

Dua jalur komunikasi yang sengaja dibuat sempit (D78, D79):

| | `listing_faqs` | `order_messages` |
|---|---|---|
| Kapan | Sebelum memesan | Setelah order diterima |
| Siapa menulis | Provider, satu arah | Client, pemilik, pekerja yang ditugaskan |
| Terbaca siapa | Semua calon client | Peserta order itu saja |
| Masa aktif | Selama listing tayang | `ACCEPTED` sampai `settlement_due_at`, lalu read-only |

**Percakapan pra-order sengaja tidak ada.** Alasan utamanya posisi penelitian: tanya jawab sebelum order adalah langkah pertama menuju model quotation yang sudah ditolak D23, dan begitu masuk, pembeda direct browse-and-book di usulan ide hilang. Ditambah tidak ada SLA yang bisa ditegakkan, volume tidak terbatas, dan risiko disintermediasi maksimal.

**Jangan menamainya chat.** `chat_sessions` dan `chat_messages` milik chatbot AI. Di laporan selalu disebut "pesan dalam order".

### 3.3 Kebijakan Delete

| Kebijakan | Dipakai untuk |
|---|---|
| `restrict` | Semua relasi yang menyentuh order dan uang (`orders`, `payments`, `refunds`, `disputes`, `reviews`, `wallet_transactions`, `withdrawals`), plus `provider_workers.user_id` dan `order_checkins.worker_id` |
| `cascade` | Data turunan murni (`user_addresses`, `verification_tokens`, `refresh_tokens`, `kyc_documents`, `listing_photos`, `listing_faqs`, `listing_option_prices`, `worker_listings`, `order_crew`, `order_messages`, `order_status_histories`, `chat_messages`, `dispute_evidences`) |
| `set null` | Kolom aktor opsional (`changed_by_user_id`, `reviewed_by`, `verified_by`, `updated_by`, `approved_by`, `accepted_by`) |
| Soft delete | `listings.deleted_at`, `subcategory_attributes.is_active`, `listing_faqs.is_active` |

**Perhatikan `provider_workers.user_id` memakai `restrict`, bukan `cascade`.** Karena `orders.assigned_worker_id` merujuk ke sana, kalau akun pekerja dihapus, riwayat order yang pernah dia kerjakan tidak boleh ikut hilang.

### 3.4 Constraint SQL Manual (Wajib)

Prisma tidak mendukung partial unique index maupun CHECK constraint. Migrasi kedua (`migration-constraints.sql`) berisi 19 CHECK constraint dan 12 index. **Tanpa file ini, dua belas pengaman kritikal tidak aktif.**

| ID | Constraint | Kalau tidak ada |
|---|---|---|
| H1 | Saldo wallet tidak boleh negatif | Provider bisa menarik dana melebihi saldonya |
| H2 | Satu order satu pembayaran lunas dan satu invoice aktif | Client membayar dua kali dari tab lama, escrow di-hold dua kali |
| H3 | Satu order satu `ESCROW_HOLD` dan satu `ESCROW_RELEASE`, selamanya | Dana bisa dilepas ganda |
| H4 | **Satu pekerja tidak boleh punya dua order in-flight** | Satu orang menerima dua pekerjaan fisik bersamaan |
| H5, H53 | Komposisi dan konsistensi nominal order | Nominal order tidak konsisten, dan tidak jelas sisi mana yang salah |
| H6 | Ledger harus bergerak, rating 1 sampai 5, `distance_meters >= 0` | Baris sampah masuk ledger |
| H18 | Index GIN untuk `listings.attributes` | Filter atribut dinamis melakukan full table scan |
| H23 | **Eksklusivitas keanggotaan pekerja** | Satu orang aktif di dua usaha, `is_available` jadi ambigu dan H4 pecah |
| H24 | `assigned_worker_id` wajib terisi mulai `ACCEPTED` | Order berjalan tanpa penanggung jawab |
| H32 | Unique pemetaan pekerja ke listing | Pemetaan ganda |
| H33, H62 | Unique token verifikasi dan refresh token | Tabrakan token |
| H44 | Unique kru order | Satu pekerja tercatat dua kali sebagai pendamping |
| H54 | Unique harga opsi per listing | Satu opsi punya dua harga |
| H63 | Sesi chat wajib punya identitas | Sesi tanpa identitas, rate limiting per sesi tidak bisa ditegakkan |
| H69 | Peran dan panjang pesan dalam order | Admin ikut mengirim dan `read_at` jadi ambigu |

#### Definisi in-flight (H4)

**Kuncinya pindah dari provider ke pekerja (D40).** Kalau index lama pada `provider_profile_id` dipertahankan, usaha dengan lima pekerja tetap hanya bisa memegang satu order, dan fitur tenaga kerja yang diminta Pembimbing 1 justru diblokir oleh constraint sendiri.

Predikat in-flight bergantung pada status **dan** mode, karena "sedang terikat pekerjaan" berarti berbeda di dua mode.

| Status | In-flight | Alasan |
|---|---|---|
| `PENDING_ACCEPTANCE` | Tidak | Pekerja belum ditugaskan, `assigned_worker_id` masih NULL |
| `ACCEPTED`, `PAID` | **Hanya `AVAILABLE_NOW`** | Available Now berarti sekarang, jendelanya hanya belasan menit. Order `SCHEDULED` bisa berstatus `PAID` selama berhari-hari sebelum jadwalnya, jadi kalau ikut dihitung, mode Scheduled praktis tidak bisa dipakai |
| `ON_THE_WAY`, `ARRIVED`, `IN_PROGRESS`, `AWAITING_VERIFICATION` | Ya | Pekerjaan fisik sedang berlangsung |
| `COMPLETED` | Tidak | Pekerjaan sudah selesai. Holding window murni soal uang |
| `DISPUTED` | **Tidak** | Dispute adalah proses administratif yang bisa makan berhari-hari. Kalau memblokir, client yang jengkel bisa membuka dispute semata-mata untuk melumpuhkan penghasilan penyedia |
| Terminal lainnya | Tidak | |

```sql
CREATE UNIQUE INDEX uniq_inflight_order_per_worker
  ON orders (assigned_worker_id)
  WHERE assigned_worker_id IS NOT NULL
    AND (status IN ('ON_THE_WAY', 'ARRIVED', 'IN_PROGRESS', 'AWAITING_VERIFICATION')
         OR (booking_mode = 'AVAILABLE_NOW' AND status IN ('ACCEPTED', 'PAID')));
```

**Satu index, bukan dua.** Kalau predikatnya dipecah menjadi dua index terpisah, pekerja yang sedang `IN_PROGRESS` masih bisa menerima order Available Now baru, karena keduanya jatuh di index berbeda dan tidak saling bertabrakan.

Pelanggaran constraint (Prisma `P2002`) dipetakan ke 409 `WORKER_HAS_INFLIGHT_ORDER`, bukan 500.

#### Yang tidak dijaga basis data

Empat aturan penting ditegakkan **service layer**, jadi wajib punya unit test sendiri:

| ID | Aturan | Kenapa tidak bisa di basis data |
|---|---|---|
| H25 | Bentrok jadwal antar order `SCHEDULED` | Unique index tidak bisa memeriksa **irisan rentang waktu**, hanya kesamaan nilai. Solusi kedapnya butuh `EXCLUDE` constraint dengan `btree_gist` dan kolom `tstzrange` baru |
| H45 | Pendamping ikut diblokir ketersediaannya | Index in-flight hanya melihat `assigned_worker_id` |
| H70 | Masa aktif pesan dalam order | Bergantung pada status order dan perbandingan terhadap `now()`, yang tidak immutable |
| H71 | Pengirim pesan wajib peserta order | Pemeriksaan join, bukan pemeriksaan per baris |

**Rumus bentrok jadwal (H25):**

```
Untuk order SCHEDULED, tolak kalau ada order SCHEDULED lain milik pekerja
yang sama (sebagai assigned_worker_id ATAU sebagai pendamping di order_crew)
dengan rentang

    [scheduled_at, scheduled_at + snapshot_duration_minutes + buffer)

yang beririsan dengan rentang order baru.
Status yang dihitung: ACCEPTED dan PAID.
```

**Kasus batas yang wajib masuk unit test:** order yang berdempetan persis, dan order yang hanya beririsan di buffer.

**Kasus silang antar mode (H28):** pekerja punya jadwal pukul 14.00, lalu pukul 13.00 masuk order Available Now. Tolak Available Now kalau ada order `SCHEDULED` berstatus `ACCEPTED` atau `PAID` (D108) milik pekerja itu yang jatuh dalam rentang `now + snapshot_duration_minutes + buffer`.

### 3.5 Parameter Sistem (`platform_settings`)

Disimpan sebagai key-value JSONB supaya bisa diubah saat eksperimen tanpa deploy ulang. Diubah admin lewat `PATCH /admin/settings` (Bagian 4.4). Seluruh nilai bilangan bulat, dan rentangnya dijaga di jalur tulis (D181, sesi 10c). Server membaca ulang nilainya setiap kali dibutuhkan tanpa cache, jadi perubahan langsung berlaku di permintaan berikutnya. Baris yang belum ada atau isinya tidak sah memakai nilai default. Enam parameter juga bisa dibaca publik lewat `GET /settings`: `withdrawal_min_amount`, `withdrawal_admin_fee`, `order_message_max_length`, `dispute_evidence_max_size_mb`, `kyc_document_max_size_mb` (D332), dan `listing_faq_max_items` (D357).

| Key | Nilai default | Rentang | Fungsi |
|---|---|---|---|
| `platform_fee_percentage` | 10 | 0 sampai 30 | Komisi platform dari penyedia. 0 berarti tanpa komisi (sesi 10c) |
| `geolocation_radius_meters` | 100 | 10 sampai 1.000 | Radius toleransi validasi kedatangan |
| `available_now_response_minutes` | 5 | 1 sampai 60 | SLA respons mode Available Now |
| `scheduled_approval_hours` | 24 | 1 sampai 72 | SLA respons mode Scheduled, tetap dipotong `scheduled_at` dikurangi `payment_window_minutes` (D106) |
| `settlement_holding_hours` | 24 | 1 sampai 168 | Holding window escrow dan batas akhir membuka dispute |
| `payment_window_minutes` | 10 | 5 sampai 120 | Batas waktu bayar setelah order diterima |
| `verification_max_attempts` | 5 | 3 sampai 10 | Batas percobaan kode verifikasi |
| `verification_lockout_minutes` | 15 | 1 sampai 1.440 | Durasi lockout setelah batas terlampaui |
| `available_now_offer_limit` | 5 | 1 sampai 20 | Jumlah pekerja yang ditawari satu order mendadak |
| `worker_presence_timeout_minutes` | 10 | 1 sampai 60 | Toleransi putus sinyal sebelum pekerja dianggap offline |
| `schedule_conflict_buffer_minutes` | 30 | 0 sampai 240 | Jeda perjalanan antar order Scheduled. 0 berarti tanpa jeda (H89) |
| `email_retry_max_attempts` | 3 | 0 sampai 10 | Percobaan ulang oleh cron untuk email gagal, di luar pengiriman pertama. Nol mematikan retry (sesi 10a) |
| `guest_chat_message_limit` | 20 | 1 sampai 200 | Batas pesan per sesi chatbot tamu |
| `guest_chat_ip_hourly_limit` | 50 | 1 sampai 1.000 | Batas pesan chatbot per alamat IP per jam |
| `guest_chat_daily_global_limit` | 250 (D160) | 1 sampai 500 | Rem darurat seluruh chatbot tamu, menyesuaikan kuota API key Gemini (500 RPD model Flash Lite). Dihitung per hari kalender WITA (D154) |
| `guest_chat_session_hours` | 24 | 1 sampai 168 | Masa berlaku sesi chat tamu (D155) |
| `listing_faq_max_items` | 10 | 1 sampai 30 | Batas butir FAQ per listing. Tidak bisa diturunkan di bawah jumlah FAQ aktif terbanyak yang sudah ada, karena V12 membaca kunci ini (409 `SETTING_CONFLICTS_WITH_DATA`) |
| `order_message_max_length` | 2000 | 100 sampai 2.000 | Batas panjang satu pesan dalam order. Batas atas mengikuti CHECK `chk_order_message_content_length` |
| `order_message_rate_per_minute` | 20 | 1 sampai 120 | Batas pesan per menit per pengirim |
| `review_window_days` | 14 | 1 sampai 90 | Batas memberi review sejak `completed_at` (D179, sesi 10b) |
| `kyc_document_max_size_mb` | 5 | 1 sampai 10 | Batas ukuran satu dokumen e-KYC. Berkas ditahan di memori (multer `memoryStorage`) |
| `dispute_evidence_max_size_mb` | 5 | 1 sampai 10 | Batas ukuran satu bukti dispute |
| `orphan_upload_cleanup_hours` | 24 | 3 sampai 168 | Umur berkas tanpa baris basis data sebelum dibersihkan cron. Minimal di atas umur signed upload URL Supabase (2 jam) |
| `withdrawal_min_amount` | 50000 | 10.000 sampai 10.000.000 | Nominal minimum satu pengajuan withdrawal (D84) |
| `withdrawal_admin_fee` | 6500 | 0 sampai 50.000 | Admin fee flat per pengajuan withdrawal, perkiraan biaya payout Xendit (D84). Harus lebih kecil dari `withdrawal_min_amount` efektif |

**Kunci yang tidak dibaca server (sesi 10c).** Empat kunci berikut tercantum di register Bagian 6.5 tetapi **tidak dibaca server dari `platform_settings`**. Karena itu keempatnya tidak terdaftar, tidak tampil di `GET /admin/settings`, dan ditolak 422 oleh `PATCH`. Kalau tetap bisa diubah, admin mengubah angka yang tidak berefek apa pun.

| Key | Nilai acuan | Alasan |
|---|---|---|
| `access_token_ttl_minutes` | 15 | Dibaca dari env `JWT_ACCESS_TTL_MINUTES` (Bagian 5.6), karena TTL token adalah konfigurasi keamanan saat start, bukan parameter eksperimen |
| `refresh_token_ttl_days` | 30 | Dibaca dari env `REFRESH_TOKEN_TTL_DAYS`, alasannya sama |
| `worker_location_move_threshold_meters` | 200 | Hanya relevan untuk frontend, yang memutuskan kapan koordinat dikirim ulang (D66). Backend menerima setiap `PATCH /workers/me/location` |
| `worker_location_max_interval_minutes` | 5 | Sama, hanya relevan untuk frontend (D66) |

### 3.6 State Machine Order

15 status, 22 transisi legal. Detail guard dan efek samping ada di `State-Machine-Order.md`.

```
PENDING_ACCEPTANCE -> ACCEPTED | REJECTED* | EXPIRED* | CANCELLED
ACCEPTED           -> PAID | PAYMENT_EXPIRED* | CANCELLED
PAID               -> ON_THE_WAY | CANCELLED
ON_THE_WAY         -> ARRIVED | CANCELLED
ARRIVED            -> IN_PROGRESS | DISPUTED
IN_PROGRESS        -> AWAITING_VERIFICATION | DISPUTED
AWAITING_VERIFICATION -> COMPLETED | DISPUTED
COMPLETED          -> SETTLED* | DISPUTED
DISPUTED           -> SETTLED* | REFUNDED*
CANCELLED          -> REFUNDED*          (hanya jika sudah ada pembayaran lunas)

* = terminal
```

**Penambahan tenaga kerja tidak menambah satu pun state.** Yang berubah adalah siapa pelakunya:

| Transisi | Pelaku |
|---|---|
| Menerima atau menolak, mode `SCHEDULED` | Pemilik provider, sekaligus menugaskan pekerja |
| Menerima atau menolak, mode `AVAILABLE_NOW` | **Pekerja atau pemilik**, siapa cepat dia dapat (D70) |
| Berangkat, check-in, mulai, selesai, verifikasi kode | **Pekerja yang ditugaskan saja** |
| Membatalkan dan membuka sengketa | Client, pemilik, admin. **Pekerja tidak** |

**Kenapa pekerja tidak boleh membatalkan atau membuka sengketa.** Keduanya menyentuh dana yang masuk ke wallet usaha. Pekerja yang berhalangan memberi tahu pemiliknya, dan pemilik memakai penggantian penanggung jawab yang tidak membatalkan order sama sekali.

Tiga sifat yang membuat alur dana mudah dibuktikan:

1. **Uang hanya bergerak di enam transisi:** `ACCEPTED -> PAID`, `PAID -> CANCELLED`, `ON_THE_WAY -> CANCELLED`, `COMPLETED -> SETTLED`, `DISPUTED -> SETTLED`, `DISPUTED -> REFUNDED`. `REFUND_DEDUCTION` ditulis saat pembatalan atau putusan, bukan saat refund Xendit selesai (D132). Audit cukup memeriksa enam jalur, bukan dua puluh dua
2. **`ESCROW_RELEASE` hanya terjadi satu kali di satu pintu**, karena semua jalur sukses bermuara ke `SETTLED` yang bersifat terminal
3. **Refund selalu memotong `balance_pending`, tidak pernah `balance_available`**, karena refund hanya mungkin dari `CANCELLED` atau `DISPUTED`

**Aturan implementasi:** tidak ada satu pun bagian kode yang boleh menulis `orders.status` secara langsung. Semua lewat `transitionOrder()` yang mengunci baris dengan `SELECT ... FOR UPDATE`, memvalidasi transisi (409 jika ilegal), memvalidasi aktor (403 jika tidak berhak), **memvalidasi identitas pelaksana** (403 jika bukan `assigned_worker_id`), menjalankan guard, menulis `order_status_histories`, lalu menjalankan efek samping. Seluruhnya dalam satu transaksi basis data, kecuali panggilan API eksternal yang wajib dilakukan setelah commit.

**Pengecualian: klaim Available Now tidak lewat `transitionOrder()`.** `SELECT ... FOR UPDATE` tidak cukup saat lima pekerja menekan tombol bersamaan, karena barisnya belum terkunci. Klaimnya memakai UPDATE bersyarat atomik lebih dulu, baru guard diperiksa di transaksi yang sama:

```sql
UPDATE orders
SET    status = 'ACCEPTED',
       assigned_worker_id = :worker_id,
       accepted_by = :actor_user_id,
       accepted_at = now()
WHERE  id = :order_id
  AND  status = 'PENDING_ACCEPTANCE'
  AND  assigned_worker_id IS NULL
RETURNING id;
```

Nol baris berarti sudah keduluan: 409 `ORDER_ALREADY_CLAIMED`, dan kirim event Socket.IO supaya kartunya hilang dari layar pekerja lain dan dari dashboard pemilik.

### 3.7 Operasi yang Mengubah Order Tanpa Mengubah Status

Dua operasi ini bukan transisi, jadi tidak lewat `transitionOrder()`, tapi wajib dicatat di `order_status_histories` lewat `metadata`.

| Operasi | Aktor | Batas waktu | Guard |
|---|---|---|---|
| Ganti penanggung jawab (D44) | Pemilik | Sebelum `ON_THE_WAY` | Pengganti terpetakan ke listing, `ACTIVE`, `accepts_assignments = true`, tidak in-flight, tidak bentrok jadwal |
| Ubah daftar pendamping (D69) | Pemilik | Sebelum `ON_THE_WAY`, **mode `SCHEDULED` saja** | Tiap pendamping `ACTIVE`, tidak in-flight, tidak bentrok jadwal. Tidak wajib terpetakan |

Penggantian penanggung jawab inilah yang membuat keputusan menugaskan pekerja saat accept (D42) tidak kaku. Fleksibilitas pemilik tetap ada, cuma pindah dari "menunda keputusan" jadi "boleh mengubah keputusan".

---

## 4. API Endpoints dan Contracts

### 4.1 Konvensi Umum

| Aspek | Ketentuan |
|---|---|
| Base URL | `/api/v1` |
| Format | JSON, `Content-Type: application/json` |
| Autentikasi | `Authorization: Bearer <access token JWT>`, masa berlaku 15 menit |
| Perpanjangan sesi | `POST /auth/refresh` dengan refresh token, yang sekaligus dirotasi |
| Penamaan | Path `kebab-case` jamak, field body `snake_case` mengikuti kolom basis data |
| Timestamp | ISO 8601 UTC (`2026-09-30T07:30:00.000Z`) |
| Uang | Integer rupiah dalam JSON, `decimal` di basis data. Tidak ada pecahan sen |
| Koordinat | `number` derajat desimal, latitude 8 desimal, longitude 8 desimal |
| Paginasi | Query `page` (default 1) dan `limit` (default 20, maksimal 100) |
| Idempotency | Endpoint transisi order aman diulang: pengulangan menghasilkan 409, bukan efek samping ganda |

**Envelope respons sukses:**

```json
{ "success": true, "data": { }, "meta": { "page": 1, "limit": 20, "total": 0 } }
```

**Envelope respons gagal:**

```json
{ "success": false, "error": { "code": "ORDER_TRANSITION_NOT_ALLOWED", "message": "…", "details": [] } }
```

### 4.2 Status Code

| Kode | Dipakai untuk |
|---|---|
| 200 | Berhasil |
| 201 | Sumber daya dibuat |
| 400 | Bentuk permintaan salah, misalnya JSON tidak sah |
| 401 | Token tidak ada atau tidak valid |
| 403 | Aktor tidak berhak, termasuk pekerja yang bukan penanggung jawab |
| 404 | Tidak ada atau bukan milik pemanggil |
| 409 | Kondisi sumber daya tidak sesuai |
| 422 | Isi permintaan tidak lolos validasi |
| 429 | Melewati rate limit atau terkena lockout |
| 500 | Kesalahan tidak tertangani |
| 502 | Layanan eksternal (Xendit, Gemini, SMTP) gagal merespons |
| 503 | Dependensi wajib tidak dapat dihubungi |

**Tiga pembedaan yang disengaja.** 409 dan 400: masalahnya bukan input yang salah melainkan kondisi order. 403 dan 409: transisi `COMPLETED -> SETTLED` legal, tetapi hanya boleh dilakukan `SYSTEM`. 403 karena peran dan 403 karena identitas: pekerja boleh melakukan `PAID -> ON_THE_WAY`, tapi hanya untuk order yang ditugaskan kepadanya.

### 4.3 Daftar Endpoint

Kolom akses: **P** publik, **C** client (user login), **PR** provider terverifikasi, **W** pekerja aktif, **A** admin, **S** sistem (webhook, tanpa JWT).

#### Authentication dan sesi

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| POST | `/auth/register` | P | Registrasi akun, mengirim email verifikasi |
| POST | `/auth/login` | P | Login, mengembalikan access token dan refresh token |
| POST | `/auth/refresh` | P | Tukar refresh token, sekaligus merotasinya |
| POST | `/auth/logout` | C | Cabut refresh token perangkat ini |
| POST | `/auth/logout-all` | C | Cabut seluruh refresh token milik user |
| GET | `/auth/sessions` | C | Daftar perangkat yang aktif |
| GET | `/auth/me` | C | Profil pemanggil beserta status provider dan pekerja |
| POST | `/auth/verify-email` | P | Verifikasi lewat token dari email |
| POST | `/auth/resend-verification` | C | Kirim ulang, membatalkan token lama |
| POST | `/auth/forgot-password` | P | **Selalu membalas sukses**, walau email tidak terdaftar |
| POST | `/auth/reset-password` | P | Ganti password lewat token, mencabut seluruh sesi |
| POST | `/auth/confirm-email-change` | P | Konfirmasi lewat token dari inbox baru |

#### User dan alamat

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| PATCH | `/users/me` | C | Ubah nama, telepon, avatar |
| POST | `/users/me/change-password` | C | Ganti password |
| PATCH | `/users/me/email` | C | Ajukan penggantian email, **wajib password saat ini** |
| DELETE | `/users/me/email-change` | C | Batalkan permintaan penggantian |
| GET | `/users/me/addresses` | C | Daftar alamat |
| POST | `/users/me/addresses` | C | Tambah alamat |
| PATCH | `/users/me/addresses/:id` | C | Ubah alamat |
| DELETE | `/users/me/addresses/:id` | C | Hapus alamat |

#### Provider dan e-KYC

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| POST | `/providers/apply` | C | Ajukan diri menjadi provider, memilih `provider_type` |
| POST | `/providers/me/kyc-documents` | C | Unggah dokumen e-KYC sesuai tipe. **`multipart/form-data`, berkasnya lewat API** (D80) |
| GET | `/providers/me` | C | Status pengajuan dan profil sendiri |
| PATCH | `/providers/me` | PR | Ubah profil bisnis, alamat basis, radius layanan |
| POST | `/providers/me/type-upgrade` | PR | Ajukan perubahan `provider_type` |
| GET | `/providers/:id` | P | Profil publik penyedia |
| GET | `/admin/provider-applications` | A | Daftar pengajuan, filter status |
| GET | `/admin/provider-applications/:id` | A | Detail pengajuan beserta dokumen (signed URL) dan `missing_documents`. Berlaku untuk profil usaha mana pun, sehingga dipakai juga untuk membuka dokumen permintaan naik tipe |
| POST | `/admin/provider-applications/:id/approve` | A | Setujui, memicu pembuatan wallet **dan baris pekerja pemilik** |
| POST | `/admin/provider-applications/:id/reject` | A | Tolak beserta alasan |
| GET | `/admin/type-upgrade-requests` | A | Antrean pengajuan perubahan tipe |
| PATCH | `/admin/type-upgrade-requests/:id` | A | Setujui atau tolak perubahan tipe |

#### Pekerja dan pemetaan

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| POST | `/providers/:id/worker-applications` | C | Melamar jadi pekerja, sekaligus mencentang listing ACTIVE milik usaha itu (1 sampai 50). Wajib email terverifikasi (D62). Body juga memuat `experience_note` dan `display_name` opsional |
| GET | `/providers/me/workers` | PR | Daftar pekerja dan pelamar |
| POST | `/providers/me/workers/:id/approve` | PR | Setujui pelamar beserta pemetaan finalnya |
| POST | `/providers/me/workers/:id/reject` | PR | Tolak pelamar |
| DELETE | `/providers/me/workers/:id` | PR | Keluarkan pekerja, jadi `RESIGNED` |
| PUT | `/providers/me/workers/:id/listings` | PR | Atur ulang pemetaan pekerja ke listing |
| PUT | `/providers/me/listings/:id/workers` | PR | Atur pemetaan dari sisi listing |
| PATCH | `/providers/me/workers/:id/assignments-setting` | PR | Ubah `accepts_assignments` |
| GET | `/workers/me` | W | Profil keanggotaan sendiri |
| PATCH | `/workers/me/availability` | W | Toggle `is_available`, **wajib menyertakan koordinat** |
| PATCH | `/workers/me/location` | W | Perbarui posisi terkini |
| GET | `/workers/me/orders` | W | **Tidak diimplementasikan.** Fungsinya dipenuhi `GET /orders?as=worker` (penanggung jawab, tawaran terbuka, dan pendamping) |

#### Katalog

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| GET | `/categories` | P | Daftar kategori aktif |
| GET | `/categories/:id/subcategories` | P | Sub-kategori dalam satu kategori |
| GET | `/subcategories/:id/attributes` | P | Definisi atribut dinamis, dipakai form listing dan panel filter |
| POST/PATCH/DELETE | `/admin/categories[/:id]` | A | CRUD kategori |
| POST/PATCH/DELETE | `/admin/subcategories[/:id]` | A | CRUD sub-kategori |
| POST/PATCH/DELETE | `/admin/subcategories/:id/attributes[/:attrId]` | A | CRUD atribut dinamis |
| POST | `/taxonomy-requests` | PR | Ajukan usulan taksonomi, validasi bercabang per jenis |
| GET | `/taxonomy-requests/mine` | PR | Usulan milik sendiri beserta statusnya |
| GET | `/admin/taxonomy-requests` | A | Antrean usulan, larik datar terurut per sub-kategori, kunci atribut, dan waktu, dengan status bawaan PENDING |
| GET | `/admin/catalog` | A | Pohon kategori, sub-kategori, dan atribut termasuk yang nonaktif, untuk halaman katalog admin (D342) |
| PATCH | `/admin/taxonomy-requests/:id` | A | Setujui, tolak, atau tandai `MERGED` |

#### Listing, harga opsi, dan FAQ

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| GET | `/listings` | P | Pencarian dan filter |
| GET | `/listings/:id` | P | Detail listing, penyedia, foto, FAQ, opsi berbayar, dan `reviews`: tiga review tampil terbaru (sesi 10b). 404 untuk jasa di sub-kategori atau kategori nonaktif, sama dengan pencarian; berlaku juga untuk FAQ dan ulasan publik (H223) |
| POST | `/providers/me/listings` | PR | Buat listing |
| GET | `/providers/me/listings` | PR | Listing milik sendiri, termasuk DRAFT dan INACTIVE, tanpa yang terhapus (D91) |
| GET | `/providers/me/listings/:id` | PR | Detail listing milik sendiri beserta status, pekerja terpetakan, dan seluruh harga opsi (D91) |
| PATCH | `/providers/me/listings/:id` | PR | Ubah listing. Field `status` pada jasa SUSPENDED ditolak 403 `FORBIDDEN_ACTOR`; hanya admin yang mengubah penangguhan (H222) |
| DELETE | `/providers/me/listings/:id` | PR | Soft delete |
| PUT | `/providers/me/listings/:id/option-prices` | PR | Atur opsi yang dilayani beserta deltanya |
| POST | `/providers/me/listings/:id/photos` | PR | Tambah foto |
| DELETE | `/providers/me/listings/:id/photos/:photoId` | PR | Hapus foto. Sisa foto dinomori ulang, dan foto berikutnya menjadi utama kalau yang dihapus foto utama (D356) |
| PUT | `/providers/me/listings/:id/photos/order` | PR | `{ photo_ids }` persis seluruh foto jasa itu; urutan ditulis ulang 0 sampai n-1, foto pertama menjadi utama (D356) |
| GET | `/listings/:id/faqs` | P | Daftar FAQ sebuah listing |
| PUT | `/providers/me/listings/:id/faqs` | PR | Tulis ulang seluruh FAQ listing |

Query parameter `GET /listings`:

| Parameter | Tipe | Keterangan |
|---|---|---|
| `q` | string | Kata kunci pada judul dan deskripsi |
| `category_id`, `subcategory_id` | uuid | Filter kategori |
| `provider_id` | uuid | Jasa tayang satu penyedia, dengan aturan tayang D96 (D422) |
| `lat`, `lng`, `radius_km` | number | Filter lokasi. `lat` dan `lng` wajib berpasangan, `radius_km` opsional dan hanya sah kalau ada lokasi (D98) |
| `available_now` | boolean | Hanya listing yang punya pekerja idle. **Join ke `worker_listings` dan `provider_workers`**, bukan membaca kolom |
| `booking_mode` | enum | `SCHEDULED` atau `AVAILABLE_NOW` |
| `price_min`, `price_max` | integer | Rentang harga dasar listing |
| `attr[<key>]` | string | Filter atribut dinamis, contoh `attr[jenis_kendaraan]=SUV` |
| `sort` | enum | `distance`, `price_asc`, `price_desc`, `rating`, `popular` |

**Aturan implementasi filter lokasi (wajib):** jalankan bounding box terlebih dahulu di klausa WHERE, baru hitung Haversine presisi pada baris yang lolos. Kalau Haversine dihitung langsung untuk semua baris, index tidak terpakai dan hasil stress testing akan buruk.

**Arti filter lokasi (D98).** `lat`, `lng` adalah lokasi client. Listing muncul kalau lokasi client berada di dalam `service_radius_km` usahanya. Jarak diukur dari lokasi tetap usaha (`base_latitude`, `base_longitude`), atau dari pekerja online terdekat yang terpetakan ke listing itu kalau `available_now=true`. `radius_km` adalah penyaring tambahan yang opsional, dan `sort=distance` memakai jarak yang sama.

**Status online pada `available_now` (D99).** Daftar pekerja yang terhubung lewat Socket.IO dibaca dari memori proses API dan disisipkan ke query sebagai `id = ANY(...)`. Sampai pelacaknya dibangun di Fase 6, filter memakai `is_available` saja.

**Catatan harga pada hasil pencarian.** Karena opsi berbayar, harga di kartu hasil ditampilkan sebagai "mulai dari", yaitu `listings.price` tanpa delta.

#### Order

| Method | Path | Akses | Transisi |
|---|---|---|---|
| POST | `/orders` | C | (buat) `PENDING_ACCEPTANCE`. Jasa di sub-kategori atau kategori nonaktif ditolak 409 `LISTING_NOT_AVAILABLE` (Bagian 4BL register) |
| GET | `/orders` | C/PR/W | Daftar order sesuai peran. Query `status` menerima satu atau beberapa status (`status=A,B` atau `status=A&status=B`), `status=` kosong sama dengan tanpa filter, nilai tak dikenal 422 (D280) |
| GET | `/orders/:id` | C/PR/W/A | Detail order. `OrderDto` memuat field turunan H131 (`depart_available_at`, `verification_expires_at`, `verification_locked_until`, `has_review`, `review_deadline_at`, `dispute`) serta `refund` dan `late_payment` (D290), `review` milik order beserta balasan penyedia (D293), dan `client_name` untuk pemilik, penanggung jawab, dan pendamping (D314). Bentuk yang sama dipakai `GET /orders` |
| GET | `/orders/:id/history` | C/PR/W/A | Audit trail transisi. Pendamping boleh membaca (D300) |
| GET | `/orders/:id/offers` | PR | Daftar penerima tawaran Available Now: `worker_id`, nama, `distance_meters`, `offered_at`, status `OFFERED`, `DECLINED`, atau `SLA_MISSED`, urut dari yang terdekat. Hanya pemilik (D301) |
| POST | `/orders/:id/accept` | PR/W | T1 `-> ACCEPTED`. Scheduled oleh pemilik, Available Now oleh pekerja maupun pemilik |
| POST | `/orders/:id/reject` | PR | T2 `-> REJECTED`, pemilik saja di kedua mode (D102) |
| POST | `/orders/:id/decline-offer` | W | Pekerja menolak tawaran Available Now miliknya (bukan transisi). Penolakan terakhir memicu T3 (D102). Ditolak 409 `RESPONSE_DEADLINE_PASSED` setelah deadline lewat (D115) |
| PATCH | `/orders/:id/assignment` | PR | Ganti penanggung jawab (bukan transisi) |
| PUT | `/orders/:id/crew` | PR | Atur pendamping, `SCHEDULED` saja (bukan transisi) |
| POST | `/orders/:id/cancel` | C/PR/A | T4, T7, T9, T11 `-> CANCELLED` |
| POST | `/orders/:id/depart` | W | T8 `-> ON_THE_WAY` |
| POST | `/orders/:id/check-in` | W | T10 `-> ARRIVED` |
| POST | `/orders/:id/start` | W | T12 `-> IN_PROGRESS` |
| POST | `/orders/:id/finish` | W | T14 `-> AWAITING_VERIFICATION`, membuat kode |
| GET | `/orders/:id/verification-code` | C | Menampilkan kode 6 digit, hanya client pemilik order |
| POST | `/orders/:id/verification-code` | C | Meminta kode baru setelah kode kedaluwarsa. Kode yang masih berlaku dikembalikan tanpa rotasi, ditolak 429 saat terkunci (D111) |
| POST | `/orders/:id/verify` | W | T16 `-> COMPLETED` |
| POST | `/dev/orders/:id/simulate-payment` | C | T5 lewat gateway palsu. Hanya terdaftar saat `PAYMENT_GATEWAY=fake`, tidak pernah di produksi (D101) |
| POST | `/dev/workers/presence` | auth | Menandai pekerja online untuk pengujian (H92). Hanya terdaftar saat `PAYMENT_GATEWAY=fake`, kedaluwarsa per `worker_presence_timeout_minutes` |
| PATCH | `/dev/orders/:id/deadline` | C/PR/W | Memundurkan `response_deadline_at`, `payment_deadline_at`, atau `settlement_due_at` (order COMPLETED) untuk pengujian cron. Hanya saat `PAYMENT_GATEWAY=fake` |
| POST | `/dev/jobs/:job/run` | auth | Menjalankan job `response-deadline`, `payment-deadline`, `settlement`, atau `webhook-recovery`, fungsi yang sama dengan cron. Hanya saat `PAYMENT_GATEWAY=fake` |
| GET | `/orders/:id/messages` | C/PR/W/A | Riwayat pesan, terpaginasi, terbaru dulu. Admin membaca saja. Tetap terbaca setelah masa aktif lewat |
| POST | `/orders/:id/messages` | C/PR/W | Kirim pesan, hanya selama masa aktif |
| PATCH | `/orders/:id/messages/read` | C/PR/W | Tandai pesan sisi lawan sudah dibaca, sekaligus notifikasi `ORDER_MESSAGE` pemanggil untuk order itu. Balasan `{ updated }`, idempoten |

#### Pembayaran dan webhook

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| GET | `/orders/:id/payment` | C | Payment terbaru beserta `invoice_url`, apa pun statusnya. 404 kalau order belum punya payment (D123) |
| POST | `/orders/:id/payment` | C | Buat invoice untuk payment PENDING yang belum punya invoice, atau payment PENDING baru kalau tidak ada. Invoice yang masih berlaku dikembalikan apa adanya. Hanya saat `ACCEPTED` dan sebelum `payment_deadline_at` (D123, D124). Invoice membawa `success_redirect_url` ke `/pesanan/{id}?bayar=1` dan `failure_redirect_url` ke `/pesanan/{id}`, dari `APP_BASE_URL` (D291) |
| POST | `/webhooks/xendit/invoice` | S | Callback status pembayaran |
| POST | `/webhooks/xendit/payout` | S | Callback status pencairan. Dicocokkan lewat `data.reference_id` = id withdrawal, dan satu-satunya penentu COMPLETED atau FAILED (D137) |
| POST | `/webhooks/xendit/refund` | S | Callback status refund. Dicocokkan lewat `data.reference_id` = id refund (D136) |

#### Wallet dan withdrawal

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| GET | `/providers/me/wallet` | PR | Saldo available dan pending. Tersedia sejak Fase 7 (D129) |
| GET | `/providers/me/wallet/transactions` | PR | Riwayat ledger, terpaginasi, terbaru dulu. Tersedia sejak Fase 7 (D129). Baris yang terkait pesanan membawa `order_number` (D332) |
| POST | `/providers/me/withdrawals` | PR | Ajukan pencairan, saldo langsung didebit |
| GET | `/providers/me/withdrawals` | PR | Riwayat pengajuan |
| GET | `/admin/withdrawals` | A | Antrean pengajuan |
| POST | `/admin/withdrawals/:id/approve` | A | Setujui, memanggil Xendit Payout setelah commit. Gagal sementara dibalas 502 dan withdrawal tetap APPROVED untuk dicoba ulang, penolakan final dibalas 200 dengan status FAILED (D138, D139) |
| POST | `/admin/withdrawals/:id/reject` | A | Tolak, memicu `WITHDRAWAL_REVERSAL` |
| POST | `/admin/withdrawals/:id/sync` | A | Tanya status payout ke Xendit dan terapkan lewat aturan webhook (H106, D145) |
| GET | `/admin/refunds` | A | Antrean refund, bisa disaring per status |
| POST | `/admin/refunds/:id/complete` | A | Tandai selesai lewat jalur manual dengan catatan transfer wajib. Hanya dari FAILED, atau dari REQUESTED untuk metode non-API (D140, D142) |
| POST | `/admin/refunds/:id/sync` | A | Tanya status refund ke Xendit dan terapkan lewat aturan webhook (H106, D145) |

#### Dispute dan review

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| POST | `/orders/:id/disputes` | C/PR | Buka sengketa, order `-> DISPUTED`. **Pekerja tidak berhak** |
| GET | `/disputes/:id` | C/PR/A | Detail sengketa, bukti, dan **seluruh pesan dalam order** |
| POST | `/disputes/:id/evidences` | C/PR | Unggah bukti. **`multipart/form-data`** (D80) |
| GET | `/admin/disputes` | A | Antrean sengketa |
| POST | `/admin/disputes/:id/review` | A | `OPEN -> UNDER_REVIEW` |
| POST | `/admin/disputes/:id/resolve` | A | Putusan: `RELEASE`, `PARTIAL`, atau `REFUND` |
| POST | `/orders/:id/review` | C | Beri rating dan ulasan, lihat kontrak di 4.4 |
| GET | `/listings/:id/reviews` | P | Ulasan tampil sebuah listing, terpaginasi, nama reviewer disamarkan |
| POST | `/providers/me/reviews/:id/reply` | PR | Balasan penyedia, sekali. Review penyedia lain 404 |
| GET | `/admin/reviews` | A | Seluruh review termasuk yang disembunyikan, filter `is_visible` dan `listing_id`, terpaginasi (sesi 10b) |
| PATCH | `/admin/reviews/:id/visibility` | A | `{ is_visible }`, idempoten. Cache rating dihitung ulang di transaksi yang sama (sesi 10b) |

#### Chatbot

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| POST | `/chat/guest-sessions` | P | Mulai sesi tamu, mengembalikan `guest_token` |
| POST | `/chat/sessions` | C | Mulai sesi terdaftar, menyusun `personalization_snapshot` sekali per sesi |
| POST | `/chat/sessions/:id/claim` | C + `X-Guest-Token` | Klaim sesi tamu setelah mendaftar atau login, menyusun `personalization_snapshot` |
| GET | `/chat/sessions` | C | Riwayat sesi |
| GET | `/chat/sessions/:id/messages` | P/C | Riwayat percakapan |
| POST | `/chat/sessions/:id/messages` | P/C | Kirim pesan, memanggil Gemini |
| POST | `/chat/sessions/:id/end` | P/C | Akhiri sesi |

Akses **P** pada endpoint chatbot berarti sesi tamu, yang diidentifikasi lewat header `X-Guest-Token`, bukan JWT. Token mentah hanya dikembalikan sekali saat sesi dibuat, dan yang disimpan di basis data adalah hash-nya. Sesi milik orang lain dibalas 404 (D162). Setelah sesi diklaim, `X-Guest-Token` lama tidak lagi membuka sesi itu (404).

#### Notifikasi, berkas, admin

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| GET | `/notifications` | C | Daftar notifikasi IN_APP milik pemanggil, filter `is_read`, terpaginasi. `meta` memuat `unread_count`. Tiap butir membawa `recipient_role` (D369) |
| PATCH | `/notifications/:id/read` | C | Tandai dibaca. Idempoten. Milik orang lain dan baris EMAIL dibalas 404 |
| PATCH | `/notifications/read-all` | C | Tandai semua IN_APP milik pemanggil dibaca, balasan `{ updated }` |
| POST | `/uploads/signed-url` | PR | Signed URL Supabase Storage untuk unggah langsung. **Hanya untuk foto listing** (D80), hanya penyedia VERIFIED. Body opsional `content_type` (image/jpeg, image/png, image/webp) menentukan ekstensi berkas (D379) |
| GET | `/admin/reports/transactions` | A | Laporan transaksi per hari WITA, `from` dan `to` wajib (Bagian 4.4) |
| GET | `/admin/reports/providers` | A | Laporan performa penyedia termasuk SLA miss, terpaginasi |
| GET | `/admin/reports/workers` | A | Laporan performa pekerja, akurasi check-in (V2), SLA miss, terpaginasi |
| GET | `/admin/reports/revenue` | A | Laporan pendapatan platform per hari WITA, sumber sama dengan V4 dan ledger |
| GET | `/settings` | Publik | Daftar putih enam parameter: `withdrawal_min_amount`, `withdrawal_admin_fee`, `order_message_max_length`, `dispute_evidence_max_size_mb`, `kyc_document_max_size_mb` (D332), `listing_faq_max_items` (D357) |
| GET | `/admin/settings` | A | 25 parameter terdaftar beserta nilai efektif, default, rentang, dan jejak `updated_by` |
| PATCH | `/admin/settings` | A | Ubah satu atau beberapa parameter secara atomik, dengan validasi rentang dan relasi antarkunci (D181) |
| GET | `/health` | P | Health check (status API dan basis data) |

**Notifikasi (sesi 10a).** Endpoint notifikasi hanya menampilkan baris `channel = IN_APP`. Baris EMAIL adalah log pengiriman (`email_status`, `email_attempts`, `email_error`) dan tidak pernah tampil. Butir daftar: `id` (string, bigserial), `type`, `title`, `body`, `reference_type`, `reference_id`, `is_read`, `read_at`, `created_at`, urut terbaru dulu. `meta` = `{ page, limit, total, unread_count }`, dan `unread_count` selalu menghitung seluruh IN_APP yang belum dibaca, tidak terpengaruh filter. Event yang menghasilkan notifikasi ada di Bagian 7.3.

### 4.4 Kontrak Endpoint Kritikal

#### POST /orders

Request:

```json
{
  "listing_id": "uuid",
  "booking_mode": "SCHEDULED",
  "scheduled_at": "2026-10-05T02:00:00.000Z",
  "address_id": "uuid",
  "service_notes": "pagar warna hijau",
  "location_source": "SAVED_ADDRESS",
  "location_accuracy_m": null,
  "selected_options": {
    "jenis_kendaraan": "SUV",
    "layanan_tambahan": ["Poles Body"],
    "jumlah_unit": 3
  }
}
```

**Yang TIDAK boleh ada di request:** `total_amount`, `platform_fee`, `provider_earning`, atau angka nominal apa pun. Server menghitung sendiri dari `listing_option_prices`. Kalau client boleh mengirim total, siapa pun bisa memesan jasa premium seharga seribu rupiah lewat alat seperti Postman.

Alur server:

```
1. Validasi listing ACTIVE dan tidak deleted
   pemanggil bukan pemilik atau pekerja usaha pemilik listing    (D106)
   lokasi layanan di dalam service_radius_km usaha               (D106)
   response_deadline_at = min(now + scheduled_approval_hours,
     scheduled_at - payment_window_minutes), tolak kalau lewat   (D106)
2. Validasi selected_options terhadap subcategory_attributes:
     atribut OPTION wajib terisi
     nilai SELECT ada di options dan is_active
     nilai NUMBER lolos validation_rule
     opsi yang dipilih punya baris listing_option_prices dengan is_offered = true
3. HITUNG harga dari listing_option_prices:
     listing_base_amount = listings.price
     options_amount      = jumlah delta sesuai pricing_mode
     total_amount        = keduanya
     platform_fee        = total_amount * platform_fee_percentage
     provider_earning    = total_amount - platform_fee
4. Snapshot judul, atribut SPEC, opsi terpilih beserta deltanya, dan durasi
   (snapshot_duration_minutes = duration_minutes opsi terpilih kalau atribut
    OPTION-nya berdurasi, D100; selain itu disalin dari
    listings.estimated_duration_minutes, D90)
5. Set response_deadline_at sesuai mode
6. Mode AVAILABLE_NOW: susun daftar penerima tawaran, maksimal
   available_now_offer_limit pekerja terdekat yang memenuhi syarat
   dan posisinya di dalam service_radius_km dari lokasi client (D107),
   simpan ke order_offers (D102), lalu kirim Socket.IO ke mereka
   DAN ke dashboard pemilik
7. Mode SCHEDULED: notifikasi ke pemilik
```

Response 201 memuat rincian harga baris per baris, supaya client bisa menampilkan perhitungannya.

#### POST /orders/:id/accept

Request untuk mode `SCHEDULED`:

```json
{ "assigned_worker_id": "uuid", "crew_worker_ids": ["uuid", "uuid"] }
```

Request untuk mode `AVAILABLE_NOW` oleh pekerja: body kosong, pekerja adalah dirinya sendiri.
Request untuk mode `AVAILABLE_NOW` oleh pemilik: `{ "assigned_worker_id": "uuid" }`, tanpa `crew_worker_ids`.

Guard yang diperiksa, seluruhnya di dalam satu transaksi:

| Guard | Kode error kalau gagal |
|---|---|
| `now() < response_deadline_at` | 409 `RESPONSE_DEADLINE_PASSED` |
| Listing masih `ACTIVE` | 409 `LISTING_NOT_AVAILABLE` |
| Pekerja terpetakan ke listing itu | 422 `WORKER_NOT_MAPPED_TO_LISTING` |
| Keanggotaan `ACTIVE` dan `accepts_assignments = true` | 422 `WORKER_NOT_ASSIGNABLE` |
| Pekerja tidak in-flight | 409 `WORKER_HAS_INFLIGHT_ORDER` |
| Tidak bentrok jadwal | 409 `WORKER_SCHEDULE_CONFLICT` |
| Pendamping hanya pada `SCHEDULED` | 422 `CREW_NOT_ALLOWED_FOR_MODE` |
| Mode `AVAILABLE_NOW` sudah diklaim | 409 `ORDER_ALREADY_CLAIMED` |

#### POST /orders/:id/check-in

Request:

```json
{ "latitude": -8.6512345, "longitude": 115.2167890, "accuracy_meters": 12.5 }
```

Alur server:

```
1. Pastikan pemanggil adalah assigned_worker_id, bukan pekerja lain
   dan bukan pendamping                         -> 403 kalau bukan
2. Hitung Haversine DI SERVER terhadap
   service_latitude dan service_longitude       -> jangan percaya jarak dari client
3. Tulis baris order_checkins dengan worker_id, apapun hasilnya
4. Kalau jarak > geolocation_radius_meters      -> 422 CHECKIN_OUT_OF_RADIUS
   (nilainya disimpan sebagai snapshot di order_checkins.radius_threshold_meters)
5. Kalau lolos, transisi ke ARRIVED
```

**Baris `order_checkins` ditulis walaupun gagal.** Justru data percobaan gagal itulah yang paling berharga untuk Bab IV.

#### POST /orders/:id/verify

Request: `{ "code": "483920" }`

```
1. Pastikan pemanggil adalah assigned_worker_id  -> 403 kalau bukan
2. Kalau verification_locked_until belum lewat   -> 429 VERIFICATION_LOCKED
   Kalau sudah lewat dan attempts >= max, reset attempts ke 0     (D110)
3. Kalau kode sudah kedaluwarsa                  -> 422 VERIFICATION_CODE_EXPIRED
   tanpa menaikkan attempts, client meminta kode baru            (D114, D111)
4. NAIKKAN verification_attempts DULU, baru bandingkan kode.
   Kalau dibalik, percobaan yang request-nya putus di tengah tidak terhitung
5. Kalau kode salah dan attempts >= verification_max_attempts,
   set verification_locked_until = now() + verification_lockout_minutes
6. Kalau kode cocok, transisi ke COMPLETED

Kenaikan attempts dan lockout wajib tetap tersimpan walaupun request
dibalas error. Penolakan dikembalikan dari callback transaksi lalu
dilempar setelah commit, bukan dilempar di dalam transaksi.
```

#### POST /webhooks/xendit/invoice

```
1. Verifikasi header x-callback-token            -> 401 kalau tidak cocok
2. Susun event_id = invoice:<invoice_id>:<status>
   Payment dicari lewat xendit_invoice_id, lalu lewat external_id
   untuk invoice yatim (D125)
3. TRANSAKSI 1: catat webhook_events, commit langsung
4. Ambil lock dengan UPDATE bersyarat atomik.
   Nol baris berarti sedang diproses pihak lain atau sudah selesai,
   balas 200 tanpa melakukan apa-apa
5. TRANSAKSI 2: proses bisnisnya, transisi ACCEPTED -> PAID,
   tulis ledger ESCROW_HOLD
   Status PAID dan SETTLED (D127): invoice yang sama sudah PAID
   berakhir IGNORED, lalu order yang sudah punya payment PAID
   ditandai bayar dobel (D126). T5 hanya kalau order masih ACCEPTED (D119) dan
   paid_amount sama dengan amount (D120). Status EXPIRED: hanya
   payment dengan xendit_invoice_id yang cocok dan masih PENDING,
   order tidak ditransisikan (D122)
6. Setelah kunci diambil, balas 200 apapun hasilnya, supaya Xendit tidak retry.
   Galat SEBELUM kunci diambil (langkah 3 dan 4) dibalas 5xx, supaya
   Xendit mengirim ulang (D128)
   untuk kegagalan yang bukan salah jaringan
```

**Dua transaksi terpisah itu wajib.** Kalau satu transaksi, baris event ikut ter-roll back saat proses gagal dan `processing_status = FAILED` tidak akan pernah terisi.

#### POST /providers/me/kyc-documents

`Content-Type: multipart/form-data`

```
document_type: KTP
file:          <berkas biner>
```

**Berkasnya lewat API, bukan signed URL (D80).** Ini berbeda dari foto listing, dan bedanya disengaja: dokumen e-KYC menentukan seseorang layak jadi penyedia atau tidak, jadi platform harus benar-benar memeriksanya.

Alur server:

```
1. multer memoryStorage, batas kyc_document_max_size_mb
   -> 413 PAYLOAD_TOO_LARGE kalau lewat
2. Periksa MAGIC BYTES berkasnya, BUKAN Content-Type dan BUKAN
   ekstensi nama berkas. Terima image/jpeg, image/png, application/pdf
   -> 422 UNSUPPORTED_FILE_TYPE kalau bukan
3. Unggah ke Supabase Storage bucket PRIVATE
   -> 502 kalau gagal, dan JANGAN tulis baris basis data
4. Baru tulis baris kyc_documents dengan file_url
5. Kalau document_type NPWP atau BUSINESS_LICENSE, pastikan
   provider_type = BUSINESS   -> 422 kalau tidak
```

**Urutan langkah 3 dan 4 tidak boleh dibalik.** Kalau baris basis data ditulis lebih dulu lalu unggah gagal, akan ada dokumen yang tercatat tapi berkasnya tidak ada, dan admin melihat pengajuan yang tidak bisa diperiksa.

**Kenapa memeriksa magic bytes, bukan `Content-Type`.** Header itu dikirim client dan bisa dipalsukan. Berkas `.exe` yang diberi nama `ktp.jpg` dengan `Content-Type: image/jpeg` akan lolos kalau yang diperiksa hanya headernya.

Endpoint `POST /disputes/:id/evidences` memakai pola yang sama, dengan batas `dispute_evidence_max_size_mb`.

#### POST /uploads/signed-url

**Hanya untuk foto listing (D80).** Berkas publik yang jumlahnya banyak dan ukurannya besar sengaja tidak melewati API, supaya endpoint yang diukur di pengujian beban tidak ikut terbebani.

```
1. Balas signed URL bucket publik, berumur pendek
2. Frontend melakukan PUT langsung ke URL itu
3. Frontend memanggil POST /providers/me/listings/:id/photos
   dengan file_url hasilnya
```

**Celah berkas yatim.** Kalau langkah 3 tidak pernah dipanggil, berkasnya nyangkut di Storage tanpa baris `listing_photos`. Ditutup cron harian yang menghapus berkas lebih tua dari `orphan_upload_cleanup_hours` yang tidak punya baris perujuk. Jalur multipart tidak punya masalah ini, karena unggah dan penulisan baris terjadi dalam satu permintaan.

#### POST /orders/:id/messages

Request: `{ "content": "saya sudah di gerbang, unit yang mana?" }`

| Guard | Kode error |
|---|---|
| Pengirim adalah client pemilik order, pemilik provider, atau `assigned_worker_id` | 403 `NOT_ORDER_PARTICIPANT` |
| Status order antara `ACCEPTED` dan sebelum `settlement_due_at` lewat | 409 `MESSAGE_WINDOW_CLOSED` |
| Panjang isi 1 sampai `order_message_max_length` | 422 `VALIDATION_ERROR` |
| Belum melewati `order_message_rate_per_minute` | 429 `RATE_LIMIT_EXCEEDED` |

Pendamping, pekerja lain di usaha yang sama, penerima tawaran (OFFERED), dan admin sama-sama dibalas 403 `NOT_ORDER_PARTICIPANT` saat mengirim atau menandai dibaca. Admin hanya boleh `GET`. `sender_role` adalah `CLIENT`, `WORKER` (penanggung jawab, termasuk pemilik INDIVIDUAL yang ditugaskan), atau `PROVIDER`.

**Masa aktif per status (sesi 10b).** Ditegakkan service layer (H70) di dalam kunci baris order, jadi serial terhadap pembukaan sengketa.

| Status | Kirim pesan | Baca dan tandai dibaca |
|---|---|---|
| `PENDING_ACCEPTANCE` | 409 | Boleh |
| `ACCEPTED`, `PAID`, `ON_THE_WAY`, `ARRIVED`, `IN_PROGRESS`, `AWAITING_VERIFICATION` | Boleh | Boleh |
| `COMPLETED` | Boleh selama `now() < settlement_due_at` | Boleh |
| `DISPUTED` | 409, read-only apa pun status asalnya. Percakapan yang jadi bukti (D79) dibekukan saat sengketa dibuka | Boleh |
| `SETTLED`, `REFUNDED`, `CANCELLED`, `REJECTED`, `EXPIRED`, `PAYMENT_EXPIRED` | 409 | Boleh |

Balasan 201: `{ id, order_id, sender_user_id, sender_role, sender_name, content, read_at, created_at }`, dengan `id` string (bigserial). Efek samping setelah commit: event `order:message` berisi objek yang sama ke room `order:<order_id>`, lalu notifikasi in-app ke sisi lawan (Bagian 7.3 baris 27). Dibaca **per sisi**: client di satu sisi, pemilik dan penanggung jawab di sisi lain.

#### POST /orders/:id/review

Request: `{ "rating": 5, "comment": "Rapi dan tepat waktu" }`. `comment` opsional, 1 sampai 1000 karakter setelah di-trim. Field lain ditolak 422.

| Guard | Kode error |
|---|---|
| Pemanggil client pemilik order | 403 `FORBIDDEN_ACTOR` |
| Order pernah mencapai COMPLETED (`completed_at` terisi), termasuk yang kemudian disengketakan | 409 `REVIEW_NOT_ALLOWED` |
| `now() <= completed_at + review_window_days` | 409 `REVIEW_WINDOW_CLOSED` |
| Belum ada review untuk order ini (unique `reviews.order_id`) | 409 `REVIEW_ALREADY_EXISTS` |
| `rating` bilangan bulat 1 sampai 5 | 422 `VALIDATION_ERROR` |

Efek samping di transaksi yang sama: kunci baris `provider_profiles` lalu `listings` (`FOR NO KEY UPDATE`, urutan yang sama dengan T16 dan pengubahan listing), tulis review, lalu hitung ulang `rating_average` (dua desimal) dan `rating_count` listing dan penyedia dari review `is_visible = true`. Notifikasi in-app ke pemilik penyedia (7.3 baris 28). Review tidak bisa diedit atau dihapus.

`POST /providers/me/reviews/:id/reply` menerima `{ "reply": "..." }`, 1 sampai 1000 karakter, dan ditulis lewat UPDATE bersyarat `provider_reply IS NULL`. Balasan kedua 409 `REVIEW_ALREADY_REPLIED`. Butir daftar publik: `{ id, rating, comment, reviewer_name, provider_reply, provider_replied_at, created_at }`, dengan `reviewer_name` berupa kata pertama dan inisial kata kedua (`Candra W.`).

#### POST /chat/sessions/:id/messages

```
1. Tentukan identitas: JWT (terdaftar) atau guest_token (tamu)
2. Tamu: periksa tiga lapis rate limit, urutannya menurut D163
     per alamat IP     -> 429 RATE_LIMIT_EXCEEDED          (middleware memori)
     global harian     -> 503 CHATBOT_TEMPORARILY_UNAVAILABLE (pesan USER sesi user_id NULL, hari WITA, D164)
     per guest_token   -> 429 GUEST_CHAT_LIMIT_REACHED     (UPDATE bersyarat, disusul insert pesan USER)
3. Terdaftar: rate limit per akun
4. Susun prompt: daftar sub-kategori aktif
   + kunci riwayat sub-kategori dari personalization_snapshot (NULL untuk tamu),
     dipakai Gemini HANYA kalau pesan merujuk pesanan sebelumnya secara eksplisit.
     Alamat, rating, dan angka harga tidak pernah dikirim
   + riwayat percakapan dan last_intent
5. Panggil Gemini lewat LlmGateway dengan structured output (D151)
   galat 5xx -> satu kali retry dalam tenggat 8 detik yang sama (D165)
6. Rekam extracted_intent, intent_confidence, token_usage, latency_ms
7. Menurut jenis intent (D152):
     cari_jasa           -> validasi sub-kategori, cari listing, kembalikan rekomendasi
                            hasil kosong: saran mengikuti slot yang terisi (D166)
                            sesi terdaftar: urutkan ulang menurut rentang harga
                            dasar di snapshot, bukan filter
     perlu_klarifikasi   -> teruskan pertanyaan klarifikasi dari Gemini
     jasa_tidak_tersedia, sapaan, di_luar_cakupan -> templat tetap dari server
   Gemini tidak pernah menerima data listing maupun penyedia
```

#### POST /chat/sessions/:id/claim

```
1. JWT wajib (requireAuth)                   -> 401
2. X-Guest-Token wajib, 64 hex               -> 401
3. Sesi dengan id dan hash token itu ada?    -> 404 NOT_FOUND
4. Sudah diklaim (oleh siapa pun)            -> 409 CHAT_SESSION_ALREADY_CLAIMED
5. ENDED atau expires_at lewat               -> 409 CHAT_SESSION_ENDED
6. Susun personalization_snapshot akun (di luar transaksi, hanya baca)
7. UPDATE bersyarat atomik
     WHERE id, guest_token, user_id IS NULL, status ACTIVE, expires_at > now()
     SET   user_id, claimed_at = now(), expires_at = NULL, personalization_snapshot
   0 baris: baca ulang, user_id terisi -> 409 ALREADY_CLAIMED, selain itu 409 ENDED
```

guest_token tetap disimpan karena V9 menghitung sesi tamu dari kolom itu. Dua klaim paralel menghasilkan tepat satu pemenang. Setelah diklaim, sesi mengikuti batas per akun dan aturan riwayat permanen (D77, D155). Constraint `chk_guest_session_expiry` mewajibkan `expires_at` hanya untuk sesi yang belum diklaim.

**Isi `personalization_snapshot` (D27):** riwayat sub-kategori dari order berstatus PAID sampai SETTLED (maksimal 3, terbanyak lalu terbaru), kota alamat default tanpa koordinat, rata-rata rating yang diberikan, dan rentang `listing_base_amount` order. Dihitung sekali per sesi, tidak per pesan.

**Jawaban ke tamu tidak boleh memuat data pribadi penyedia** seperti nomor telepon atau alamat persis, hanya yang tampil di halaman listing publik.

#### POST /providers/me/withdrawals

```
1. amount >= withdrawal_min_amount          -> 422 WITHDRAWAL_BELOW_MINIMUM
2. Validasi saldo available cukup           -> 422 INSUFFICIENT_BALANCE
3. admin_fee  = withdrawal_admin_fee        (dibaca server, bukan dari request)
   net_amount = amount - admin_fee
4. TRANSAKSI: buat baris withdrawals status REQUESTED,
   tulis ledger WITHDRAWAL (available -= amount)
5. Commit, lalu tampilkan di antrean admin
```

Saldo didebit saat **pengajuan**, bukan saat selesai, supaya penyedia tidak bisa mengajukan berkali-kali melebihi saldonya. Yang didebit `amount` penuh, sedangkan yang dikirim ke rekening `net_amount`. Request hanya memuat `amount` dan rekening tujuan, tidak pernah memuat nominal fee (D84, H83). Rincian admin fee dan `net_amount` ditampilkan ke penyedia sebelum konfirmasi.

**Pembalikan (D134).** Saldo dikembalikan lewat satu `WITHDRAWAL_REVERSAL` sebesar `amount` penuh, termasuk admin fee, kalau admin menolak pengajuan, payout berakhir FAILED, atau payout yang sudah SUCCEEDED berubah REVERSED. Satu withdrawal paling banyak punya satu reversal. Payout dikirim dengan idempotency key berupa id withdrawal.


#### GET dan PATCH /admin/settings

`GET` mengembalikan `data` berupa larik 25 butir, terurut seperti tabel Bagian 3.5:

```json
{ "key": "geolocation_radius_meters", "value": 150, "default_value": 100, "min": 10, "max": 1000,
  "description": "...", "source": "DATABASE", "updated_by": { "id": "...", "full_name": "..." },
  "updated_at": "2026-11-17T02:00:00.000Z" }
```

`source` bernilai `DEFAULT` kalau barisnya belum ada atau isinya tidak sah, dan saat itu `value` sama dengan `default_value`. Baris basis data untuk kunci yang tidak terdaftar diabaikan.

`PATCH` menerima objek datar berisi satu kunci atau lebih, misalnya `{ "withdrawal_min_amount": 30000, "withdrawal_admin_fee": 5000 }`. Respons sama dengan `GET`.

```
1. Zod ketat: hanya kunci terdaftar, bilangan bulat (bukan string),
   dalam rentang Bagian 3.5, minimal satu kunci         -> 422 VALIDATION_ERROR
2. TRANSAKSI, diawali pg_advisory_xact_lock kunci konstan,
   sehingga dua PATCH serentak diserialkan (menutup H119)
3. Nilai efektif SESUDAH perubahan:
   withdrawal_admin_fee >= withdrawal_min_amount        -> 422, path kunci yang diubah
4. listing_faq_max_items < FAQ aktif terbanyak satu listing
                                                        -> 409 SETTING_CONFLICTS_WITH_DATA
5. upsert setiap kunci dengan updated_by = admin, description dari registri
```

Satu kunci gagal berarti tidak ada yang tertulis. Relasi antarkunci dinilai terhadap nilai sesudah perubahan, sehingga minimum dan admin fee bisa dinaikkan bersamaan walaupun urutan satu per satu akan ditolak. Tidak ada cache parameter, jadi tidak ada yang perlu diinvalidasi.

#### GET /admin/reports/*

**Periode (D180).** Query `from` dan `to` wajib, berformat `YYYY-MM-DD`, hari kalender WITA, inklusif. `to` tidak boleh sebelum `from`, dan rentang paling panjang 366 hari. Pelanggaran dibalas 422. Batasnya `[from 00.00 WITA, to+1 00.00 WITA)`, dan bucket harian memakai `(kolom AT TIME ZONE 'Asia/Makassar')::date`.

**Setiap angka dihitung pada hari WITA kejadiannya sendiri:**

| Kejadian | Kolom penentu |
|---|---|
| Order masuk | `orders.created_at` |
| Order diterima | `orders.accepted_at` |
| Order dibayar | `orders.paid_at` |
| Order selesai | `orders.completed_at` |
| Pendapatan (settled) | `orders.settled_at`, sama dengan V4 |
| Ditolak (REJECTED) dan dibatalkan (CANCELLED) | `orders.cancelled_at` |
| EXPIRED, PAYMENT_EXPIRED, REFUNDED | `order_status_histories.created_at` dengan `to_status` yang bersangkutan, karena tidak punya kolom waktu di `orders` |
| SLA miss penyedia | `orders.response_deadline_at` |
| SLA miss pekerja | `order_offers.sla_missed_at` |
| Tawaran masuk dan ditolak | `order_offers.offered_at` dan `declined_at` |
| Check-in | `order_checkins.created_at` |
| Komplain dibuka | `disputes.created_at` |

Uang dalam integer rupiah. Uang yang menyangkut penyedia dibaca dari ledger `wallet_transactions` lewat `order_id`, bukan lewat waktu baris ledger.

**`transactions` dan `revenue`.** `data = { period: { from, to, timezone: "WITA", days }, rows: [...], totals: {...} }`, dengan satu baris per hari, termasuk hari tanpa kejadian. `totals` adalah jumlah seluruh baris.

| Laporan | Kolom per baris |
|---|---|
| `transactions` | `tanggal`, `order_masuk`, `order_masuk_available_now`, `order_masuk_scheduled`, `order_dibayar`, `nilai_dibayar` (jumlah `total_amount`), `order_selesai`, `order_batal` (REJECTED, CANCELLED, EXPIRED, PAYMENT_EXPIRED), `order_direfund` |
| `revenue` | `tanggal`, `jumlah_order`, `nilai_harga_dasar`, `nilai_opsi_tambahan`, `nilai_transaksi`, `fee_dipungut`, `fee_dikembalikan`, `pendapatan_bersih` (tujuh kolom V4, hanya order SETTLED), `dana_dilepas_ke_penyedia` (ledger `ESCROW_RELEASE`), `dikembalikan_ke_client` (`fee_dikembalikan` ditambah ledger `REFUND_DEDUCTION`) |

Identitas `revenue`: `nilai_transaksi = pendapatan_bersih + dana_dilepas_ke_penyedia + dikembalikan_ke_client`. Total satu bulan WITA identik dengan baris V4 bulan itu, dibuktikan test.

**`providers` dan `workers`.** Satu baris per entitas yang punya minimal satu kejadian di periode itu, terpaginasi `page`/`limit` (Bagian 4.1). `data = { period, rows, totals }` dengan `totals` seluruh periode, bukan hanya halaman itu, dan `meta = { page, limit, total }`.

| Laporan | Kolom per baris | Urutan |
|---|---|---|
| `providers` | `provider_profile_id`, `business_name`, `provider_type`, `order_masuk`, `order_diterima`, `order_ditolak`, `order_selesai`, `sla_miss`, `persen_sla_miss`, `order_disengketakan`, `nilai_transaksi_settled`, `dana_dilepas` (ledger), `rating_average_saat_ini`, `rating_count_saat_ini` (cache saat ini, bukan per periode) | `order_masuk` turun |
| `workers` | `worker_id`, `display_name`, `membership_status`, `provider_profile_id`, `business_name`, `order_selesai_sebagai_pj`, `tawaran_masuk`, `tawaran_ditolak`, `sla_miss`, `persen_sla_miss`, `checkin_total`, `checkin_valid`, `persen_valid`, `rata_jarak_meter`, `rata_akurasi_gps` (ekspresi V2 per pekerja) | `tawaran_masuk + order_selesai_sebagai_pj` turun |

- **SLA miss penyedia** adalah order EXPIRED karena deadline, yaitu `SCHEDULED` atau `AVAILABLE_NOW` yang punya penerima dengan `sla_missed_at`. EXPIRED karena seluruh penerima menolak (D102) bukan SLA miss
- `persen_sla_miss` penyedia dihitung `sla_miss / (order_diterima + order_ditolak + sla_miss)`, sedangkan untuk pekerja `sla_miss / tawaran_masuk`
- Persentase dibulatkan dua desimal dan bernilai `null` kalau penyebutnya nol

---

## 5. Security dan Compliance

### 5.1 Autentikasi

| Aspek | Ketentuan |
|---|---|
| Password | bcrypt, cost factor 10 |
| Access token | JWT 15 menit, tanpa state, memuat `user_id`, `role`, `provider_profile_id`, `worker_id` |
| Refresh token | 30 hari, disimpan sebagai hash SHA-256 di `refresh_tokens` |
| Rotasi | Setiap pemakaian mencabut token lama dan menerbitkan pengganti dalam `family_id` yang sama |
| Deteksi pemakaian ulang | Token yang sudah `revoked_at` dipakai lagi berarti ada salinan dicuri. **Seluruh `family_id` dicabut** |
| Verifikasi email | Wajib sebelum membuat order, mengajukan diri jadi provider, atau melamar jadi pekerja |

**Kenapa payload JWT memuat `provider_profile_id` dan `worker_id`.** Karena peran ditentukan relasi, tanpa ini setiap request harus melakukan join untuk tahu pemanggil provider atau pekerja. Konsekuensinya: saat keanggotaan berubah (disetujui, resign, dikeluarkan), token lama masih memuat nilai lama sampai maksimal 15 menit. Itu dapat diterima karena middleware tetap memverifikasi keanggotaan pada operasi yang sensitif.

### 5.2 Role-Based Access Control

Middleware berlapis, dijalankan berurutan:

| Middleware | Memeriksa |
|---|---|
| `requireAuth` | Access token valid |
| `requireEmailVerified` | `email_verified_at` terisi |
| `requireProvider` | Punya `provider_profiles` berstatus `VERIFIED` |
| `requireWorker` | Punya `provider_workers` berstatus `ACTIVE` |
| `requireAdmin` | `users.role = 'ADMIN'` |
| `requireOrderParticipant` | Pemanggil adalah client, pemilik penyedia, atau pekerja yang ditugaskan |
| `requireAssignedWorker` | Pemanggil **persis** `orders.assigned_worker_id` |

**`requireAssignedWorker` adalah lapis yang paling mudah terlupa.** Peran `WORKER` saja tidak cukup: tanpa lapis ini, seorang pekerja di usaha yang sama bisa menekan Berangkat untuk order rekannya, atau memasukkan kode verifikasi order orang lain. Berlaku untuk lima transisi pelaksanaan: depart, check-in, start, finish, verify.

Pendamping di `order_crew` **tidak lolos** `requireAssignedWorker` maupun `requireOrderParticipant` biasa. Mereka hanya lolos di rute yang memakai `requireOrderParticipant({ allowCrew: true })`, yaitu `GET /orders/:id` dan `GET /orders/:id/history`, dengan field uang dikosongkan `redactForCrew` (D300). Seluruh aksi tetap menolak pendamping.

### 5.3 Enkripsi dan Data Sensitif

| Data | Perlakuan | Alasan |
|---|---|---|
| Password | bcrypt (hash) | Satu arah, tidak pernah perlu dibalik |
| Token email dan refresh token | SHA-256 (hash) | Tidak pernah perlu ditampilkan lagi ke pengguna |
| Kode verifikasi order | **AES (reversible)** | Client harus bisa melihatnya berulang kali di layar |
| Dokumen e-KYC | Diunggah **lewat API** supaya divalidasi server, disimpan di Supabase Storage bucket **private**, dibaca admin lewat signed URL berumur pendek | Berisi KTP dan selfie. Server memeriksa magic bytes, bukan `Content-Type` dari client |
| Nomor rekening | Disimpan apa adanya, hanya terlihat pemiliknya dan admin | Dibutuhkan untuk payout |

**Kontras hash dan enkripsi ini bahan sidang yang bagus**, karena menunjukkan kedua perlakuan dipilih sadar, bukan asal. Yang sebenarnya melindungi uang bukan enkripsi kode verifikasi, melainkan lockout-nya: ruang kode 6 digit hanya 1 juta kombinasi, dan tanpa batas percobaan, script sederhana bisa menghabiskannya.

### 5.4 Keamanan Lapisan Aplikasi

| Aspek | Ketentuan |
|---|---|
| Helmet | Header keamanan standar |
| CORS | Whitelist origin lewat env `CORS_ORIGIN` |
| Body limit | 1 MB. Dua route unggah multipart punya batas sendiri, `kyc_document_max_size_mb` dan `dispute_evidence_max_size_mb` |
| Unggah berkas | `multer` dengan `memoryStorage`, tidak meninggalkan berkas sementara di server. **Validasi magic bytes**, bukan `Content-Type` dari client |
| Validasi input | Zod pada seluruh body, query, dan param |
| SQL injection | Dicegah Prisma. Query mentah hanya dipakai untuk `SELECT ... FOR UPDATE` dan klaim atomik, keduanya dengan parameter terikat |
| **Perhitungan harga** | **Selalu di server.** Request tidak pernah memuat nominal |
| Enumerasi akun | `forgot-password` selalu membalas sukses |
| Webhook | Verifikasi `x-callback-token` pada setiap panggilan |

### 5.5 Rate Limiting

| Endpoint | Batas | Alasan |
|---|---|---|
| `/auth/login` | 10 per 15 menit per IP, **hanya percobaan gagal yang dihitung** (D376) | Mencegah penebakan password tanpa mengunci pengguna yang berbagi satu jaringan |
| `/auth/register` | 30 per jam per IP (D376) | Mencegah pembuatan akun palsu massal |
| `/users/me/change-password` | 5 per 15 menit per akun (D377) | Mencegah penebakan sandi lama dari sesi yang dicuri |
| `order:location_update` (socket) | 1 per detik rata-rata, ledakan 3, per socket (D378) | Mencegah banjir room dan kueri basis data |
| `/auth/forgot-password` | 3 per jam per IP, dan 3 per jam per alamat email tujuan (D118) | Mencegah banjir email. Kelebihan per email diabaikan diam-diam dengan balasan 200 yang sama, supaya tidak bisa dipakai menebak email terdaftar |
| `/auth/resend-verification` | 1 per menit per akun | Setiap panggilan mengirim email sungguhan |
| `/users/me/email` | 3 per hari per akun | Endpoint ini bisa dipakai membanjiri inbox orang lain |
| `/chat/sessions/:id/messages` terdaftar | 30 per jam per akun | Setiap pesan memanggil Gemini yang berbiaya |
| `/chat/sessions/:id/messages` tamu | 20 per sesi, 50 per jam per IP, plus rem global harian | **Prioritas tinggi.** Tanpa identitas login, endpoint ini terbuka untuk siapa saja |
| `/orders/:id/messages` | 20 per menit per pengirim | Mencegah banjir pesan |
| `/taxonomy-requests` | 3 usulan aktif per provider, lintas jenis | Menjaga antrean admin tetap wajar |
| Global | 100 per menit per IP | Pengaman umum |

Seluruh batas per IP membaca `req.ip`, yang bergantung pada pengaturan `trust proxy`. Nilainya diambil dari env `TRUST_PROXY` (D117), supaya header `X-Forwarded-For` palsu tidak bisa dipakai melewati batas saat API berjalan tanpa proxy di depannya.

### 5.6 Environment Variables

```
DATABASE_URL
JWT_SECRET
JWT_ACCESS_TTL_MINUTES
REFRESH_TOKEN_TTL_DAYS
VERIFICATION_CODE_AES_KEY
XENDIT_SECRET_KEY
XENDIT_CALLBACK_TOKEN
PAYMENT_GATEWAY            # fake atau xendit; fake ditolak saat NODE_ENV=production (D101)
TRUST_PROXY                # wajib, jumlah hop proxy tepercaya: 0 untuk lokal dan pengujian, sesuai jumlah proxy saat deploy (D117)
GEMINI_API_KEY
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
SMTP_HOST
SMTP_PORT
SMTP_USER
SMTP_PASSWORD
SMTP_FROM_ADDRESS
APP_BASE_URL
CORS_ORIGIN
NODE_ENV
PORT
```

Seluruhnya divalidasi dengan Zod saat boot. Aplikasi **gagal start** kalau ada yang kosong, bukan jalan lalu error di tengah jalan.

### 5.7 Compliance dan Etika Penelitian

| Aspek | Ketentuan |
|---|---|
| Data responden UAT | Akun uji dihapus setelah penelitian selesai |
| Dokumen e-KYC saat pengujian | Memakai data simulasi, bukan KTP asli responden |
| Nama usaha di data simulasi | Karangan, tidak memakai nama usaha nyata |
| Harga di data simulasi | Diambil dari rentang wajar pasaran, dicatat sumbernya untuk Bab IV |
| Percakapan chatbot | Direkam sebagai data penelitian, disebutkan di lembar persetujuan responden |

---

## 6. Non-Functional Requirements

### 6.1 Latensi

| Endpoint | Target p95 | Catatan |
|---|---|---|
| `GET /listings` tanpa filter lokasi | < 300 ms | |
| `GET /listings` dengan filter lokasi dan atribut | < 500 ms | Bounding box dulu, baru Haversine |
| `GET /listings?available_now=true` | < 600 ms | Join ke `worker_listings` dan `provider_workers` |
| `POST /orders` | < 500 ms | Termasuk perhitungan harga dan penyusunan daftar penerima tawaran |
| `POST /orders/:id/accept` | < 400 ms | Termasuk seluruh guard dan pemeriksaan bentrok jadwal |
| Webhook Xendit | < 200 ms sampai balas 200 | Pemrosesan bisnis boleh menyusul |
| `POST /chat/.../messages` | < 3000 ms | Didominasi latensi Gemini |
| Selain di atas | < 400 ms | |

### 6.2 Throughput dan Beban

| Skenario | Target |
|---|---|
| Pencarian listing | 50 concurrent user, latensi persentil ke-95 sesuai Bagian 6.1, error rate < 1% |
| Webhook pembayaran | 20 request per detik, tanpa duplikasi ledger |
| Klaim Available Now bersamaan | 10 klaim paralel untuk satu order, tepat 1 berhasil |

Tabel di atas adalah **beban normal dengan kriteria lulus** (D85). Stress testing dijalankan terpisah: beban dinaikkan bertahap ke 100, 150, dan 250 virtual user **tanpa kriteria lulus**, dan yang dicatat adalah titik saat latensi persentil ke-95 melewati target atau error rate melewati 1 persen sebagai batas kemampuan sistem. Pemisahan ini mengikuti definisi stress testing di Bab II, yaitu beban yang melampaui kondisi normal.

### 6.3 Ketersediaan dan Keandalan

| Aspek | Ketentuan |
|---|---|
| Transaksi basis data | Seluruh operasi yang menyentuh uang dalam satu transaksi |
| Panggilan API eksternal | **Tidak boleh** di dalam transaksi basis data |
| Idempotency webhook | `event_id` unik, lock lewat UPDATE bersyarat atomik |
| Pemulihan proses macet | Cron mengembalikan baris `PROCESSING` yang `locked_at` lebih dari 5 menit ke `FAILED` |
| Timer | Tidak ada timer di memori. Seluruh deadline disimpan sebagai kolom |

### 6.4 Penanganan Kegagalan Layanan Eksternal

| Kegagalan | Perilaku |
|---|---|
| Xendit tidak merespons saat membuat invoice di T1 | Accept tetap 200 dengan `invoice_url = null`, order tetap `ACCEPTED`, dan errornya dicatat (D104). Client memicu pembuatan ulang lewat `POST /orders/:id/payment`, dan endpoint itulah yang membalas 502 kalau Xendit tetap gagal |
| Xendit gagal saat payout | Withdrawal tetap `APPROVED`, `failure_code` dicatat, admin bisa mencoba ulang. Idempotency key berupa id withdrawal mencegah uang terkirim dua kali (D134) |
| Gemini timeout atau over quota | 502 dengan pesan ramah. Sesi chat tetap tersimpan, pesan user tetap direkam |
| SMTP gagal | `email_status = FAILED`, cron mencoba ulang maksimal 3 kali. **Tidak pernah membatalkan transisi order** |
| Supabase Storage gagal | Unggahan gagal tanpa membuat baris dokumen setengah jadi |

**Aturan lintas modul:** panggilan API eksternal tidak boleh berada di dalam transaksi basis data. Pola yang benar adalah commit dulu, panggil API, lalu perbarui hasilnya lewat webhook.

### 6.5 Skalabilitas dan Maintainability

| Aspek | Ketentuan |
|---|---|
| Model penskalaan | Vertikal (satu instance). Horizontal di luar cakupan, dan akan menuntut pemindahan rate limiter serta cache ke store bersama |
| Indexing | Seluruh kolom filter utama terindeks, termasuk `idx_listing_search`, `idx_worker_geo`, `idx_worker_matching`, `idx_order_worker_status`, `idx_order_worker_schedule`, `idx_order_sla_sweep`, `idx_order_settlement_sweep`, dan index GIN pada `listings.attributes` |
| Kueri N+1 | Dilarang. Gunakan `include` atau `select` Prisma secara eksplisit |
| Type safety | TypeScript `strict: true`. Tipe hasil generate Prisma dipakai bersama antara `apps/api` dan `apps/web` |
| Migrasi | Seluruh perubahan skema lewat Prisma Migrate. Constraint manual sebagai migrasi terpisah yang ikut masuk version control |
| Observability | Log terstruktur dengan `request_id` per permintaan, dan waktu eksekusi setiap transisi order |

### 6.6 Aturan Bisnis yang Bersifat Mengikat

Ringkasan aturan yang tidak boleh dilanggar implementasi mana pun:

1. `orders.status` hanya boleh berubah lewat `transitionOrder()`, kecuali klaim atomik Available Now yang tetap diikuti seluruh guard dalam transaksi yang sama
2. Transisi pelaksanaan hanya boleh oleh `orders.assigned_worker_id`, bukan sembarang pekerja di usaha yang sama
3. Baris `wallet_transactions` tidak pernah di-UPDATE atau dihapus
4. Satu order hanya boleh punya satu `ESCROW_HOLD` dan satu `ESCROW_RELEASE`, selamanya
5. Saldo penyedia didebit saat withdrawal diajukan, bukan saat selesai
6. Refund selalu memotong `balance_pending`, tidak pernah `balance_available`
7. **Harga selalu dihitung ulang di server**, tidak pernah menerima nominal dari client
8. Harga, atribut, opsi terpilih, dan nama penanggung jawab di-snapshot ke order saat pemesanan
9. Perhitungan jarak Haversine dilakukan di server, tidak pernah mempercayai nilai dari client
10. Seluruh deadline disimpan sebagai kolom, tidak pernah sebagai timer di memori
11. Setiap provider wajib punya minimal satu pekerja `ACTIVE` dengan `accepts_assignments = true`
12. Listing tidak boleh berpindah dari `DRAFT` ke `ACTIVE` tanpa pekerja terpetakan
13. Unggahan multipart divalidasi lewat magic bytes, dan barisnya ditulis hanya setelah berkasnya benar-benar masuk Storage

---

## 7. Background Jobs dan Real-Time

### 7.1 Cron

| Job | Jadwal | Aksi |
|---|---|---|
| Sweep response deadline | tiap 1 menit | Order `PENDING_ACCEPTANCE` yang `response_deadline_at` lewat menjadi `EXPIRED`. Untuk Available Now, isi `order_offers.sla_missed_at` dan **matikan toggle `is_available`** penerima yang belum menolak (D102), lalu beri mereka notifikasi (D116). Diproses per order dengan `FOR UPDATE SKIP LOCKED` |
| Sweep payment deadline | tiap 1 menit | Order `ACCEPTED` yang `payment_deadline_at` lewat menjadi `PAYMENT_EXPIRED`, invoice di-expire di Xendit, **kunci slot tentatif pekerja dan pendamping dilepas** |
| Sweep settlement | tiap 5 menit | Order `COMPLETED` yang `settlement_due_at` lewat dan tidak punya dispute `OPEN` atau `UNDER_REVIEW` menjadi `SETTLED` beserta `ESCROW_RELEASE`. Jalur pesan jadi read-only |
| Sweep presence pekerja | tiap 2 menit | Pekerja yang koneksi Socket.IO-nya putus lebih dari `worker_presence_timeout_minutes` dimatikan `is_available`-nya, supaya tampilan dashboard jujur |
| Pemulihan webhook macet | tiap 5 menit | `webhook_events` berstatus `PROCESSING` dengan `locked_at` lebih dari 5 menit dikembalikan ke `FAILED`, lalu event `FAILED` diproses ulang dari payload tersimpan maksimal 3 kali lewat `retry_count` (D121). Event selisih nominal (D120) tidak diulang |
| Percobaan ulang email | tiap 5 menit | Baris EMAIL berstatus `FAILED` dengan `email_attempts < email_retry_max_attempts`, ditambah baris `PENDING` dengan `email_attempts = 0` yang lebih tua dari 15 menit (proses mati setelah commit sebelum dispatch), dikirim ulang. Hanya baris yang `created_at`-nya dalam 24 jam terakhir (`EMAIL_RETRY_MAX_AGE_HOURS`); yang lebih tua dibiarkan apa adanya. Retry ke-n baru diklaim setelah `created_at` melewati jadwal kumulatif 5, 30, lalu 120 menit (`EMAIL_RETRY_BACKOFF_MINUTES`, retry di luar panjang larik memakai nilai terakhir), tanpa kolom baru (sesi 10b, dari uji sandbox 10a). Hanya `reference_type` yang punya renderer: `order`, `withdrawal`, `provider_profile`, `provider_worker`, `taxonomy_request`. Email bertoken (`verification_token`) dan baris tanpa referensi tidak pernah dikirim ulang (D177). Isi dirender ulang: subjek `Jasana: <title>`, isi `Halo <nama>`, `body`, dan baris referensi, ke `users.email` terkini. `email_attempts` hanya menghitung retry, dan klaimnya UPDATE bersyarat pada status dan hitungan, jadi dua instance tidak mengirim email yang sama dua kali. Pengiriman di luar transaksi |
| Pembersihan sesi tamu | tiap 1 jam | `chat_sessions` tamu yang `expires_at` lewat ditandai `ENDED`. Datanya tidak dihapus, karena jadi bahan pengukuran Bab IV |
| Pembersihan token kedaluwarsa | tiap 1 hari | `verification_tokens` dan `refresh_tokens` yang sudah lewat masa berlaku dihapus |
| Pembersihan berkas yatim | tiap 1 hari | Berkas di bucket foto listing yang lebih tua dari `orphan_upload_cleanup_hours` dan tidak punya baris `listing_photos` yang merujuknya dihapus dari Storage |

Setiap job memproses per batch dengan `FOR UPDATE SKIP LOCKED` dan mencatat jumlah baris yang diproses ke log.

### 7.2 Socket.IO

Autentikasi koneksi memakai access token yang sama. Room yang dipakai:

| Room | Anggota |
|---|---|
| `user:<user_id>` | Satu pengguna, di seluruh perangkatnya |
| `order:<order_id>` | Client, pemilik penyedia, dan pekerja yang ditugaskan |
| `provider:<provider_profile_id>` | Pemilik, untuk dashboard usaha |

| Event | Arah | Isi |
|---|---|---|
| `order:status_changed` | server ke room order | `order_id`, `from_status`, `to_status`, `actor`, `timestamp` |
| `order:offer` | server ke pekerja terpilih dan ke room provider | Ringkasan order Available Now beserta sisa waktu respons |
| `order:created` | server ke room provider | Order Terjadwal baru masuk, untuk memuat ulang daftar pesanan usaha (D314) |
| `order:offer_closed` | server ke pekerja terpilih dan ke room provider | Order sudah diklaim pihak lain, kartunya dihapus dari layar |
| `order:assignment_changed` | server ke room order | Penanggung jawab diganti, beserta nama lama dan baru |
| `order:location_update` | pekerja ke server ke client | Posisi pekerja saat `ON_THE_WAY`, hanya dari penanggung jawab. Hanya diteruskan, tidak menulis basis data (D112) |
| `order:message` | server ke room order | Pesan baru dalam order |
| `worker:presence` | pekerja ke server | Denyut koneksi, dasar penentuan online |
| `order:join` | client ke server | Masuk room `order:<id>`, dengan ack. Hanya client, pemilik, dan penanggung jawab yang diterima (D109) |
| `notification:new` | server ke `user:<id>` | Notifikasi IN_APP baru, setelah commit. Isinya sama dengan butir `GET /notifications` |

Socket.IO hanya mengirim pemberitahuan. **Seluruh perubahan state tetap lewat REST API**, supaya ada satu jalur otorisasi dan satu jalur audit. Satu-satunya pengecualian adalah `worker:presence`, yang memang tidak mengubah state apa pun.

### 7.3 Event Notifikasi (D178, sesi 10a)

Notifikasi hanya untuk event yang butuh perhatian pihak tertentu, bukan untuk setiap transisi. Baris IN_APP dan EMAIL ditulis lewat satu fungsi terpusat (`recordNotification`) di transaksi pemicunya (D58). Setelah commit, email dikirim dan `notification:new` diumumkan. Judul event order diberi akhiran ` (<nomor order>)`. C = client, P = pemilik usaha, W = penanggung jawab.

| # | Event | Penerima | `type` / `reference_type` | Kanal |
|---|---|---|---|---|
| 1 | Order baru masuk | P | ORDER_STATUS / order | in-app + email |
| 2 | Tawaran order sekarang | Pekerja yang ditawari | ORDER_STATUS / order | in-app + email |
| 3 | Order diterima | C, P, W | ORDER_STATUS / order | in-app + email |
| 4 | Order ditolak | C, P | ORDER_STATUS / order | in-app + email |
| 5 | Order kedaluwarsa | C, P | ORDER_STATUS / order | in-app + email |
| 6 | Toggle Available Now dimatikan (D116) | Pekerja yang SLA miss | ORDER_STATUS / order | in-app + email |
| 7 | Pembayaran berhasil | C, P, W | ORDER_STATUS / order | in-app + email |
| 8 | Pembayaran kedaluwarsa | C, P, W | ORDER_STATUS / order | in-app + email |
| 9 | Order dibatalkan | Pihak lawan pembatal (keduanya kalau admin), W | ORDER_STATUS / order | in-app + email |
| 10 | Penanggung jawab diganti | C, W lama, W baru | ORDER_STATUS / order | in-app + email |
| 11 | Pekerja berangkat | C | ORDER_STATUS / order | in-app + email |
| 12 | Pekerja tiba | C | ORDER_STATUS / order | in-app + email |
| 13 | Pekerjaan dimulai | C | ORDER_STATUS / order | **email saja**, client sudah bersama pekerja |
| 14 | Pekerjaan selesai, kode bisa dilihat | C | ORDER_STATUS / order | in-app + email |
| 15 | Order selesai | C, P, W | ORDER_STATUS / order | in-app + email |
| 16 | Dana order cair | P | ORDER_STATUS / order | in-app + email |
| 17 | Refund selesai | C | ORDER_STATUS / order | in-app + email |
| 18 | Komplain dibuka | Admin aktif dan pihak lawan | DISPUTE / order | in-app + email |
| 19 | Sengketa diputus | C, P | DISPUTE / order | in-app + email |
| 20 | Withdrawal berhasil, ditolak, gagal, atau dikembalikan bank | P | WITHDRAWAL / withdrawal | in-app + email |
| 21 | Pengajuan provider disetujui atau ditolak | Pemohon | KYC / provider_profile | in-app + email |
| 22 | Perubahan tipe usaha disetujui atau ditolak | Pemilik | KYC / provider_profile | in-app + email |
| 23 | Lamaran pekerja baru | P | WORKER_APPLICATION / provider_worker | in-app + email |
| 24 | Lamaran pekerja disetujui atau ditolak, termasuk yang gugur saat usaha turun ke INDIVIDUAL | Pelamar | WORKER_APPLICATION / provider_worker | in-app + email |
| 25 | Usulan taksonomi disetujui, ditolak, atau sudah tersedia | Pengusul | TAXONOMY_REQUEST / taxonomy_request | in-app + email |
| 26 | Anda ditambahkan sebagai pendamping | Pendamping yang baru masuk kru (accept dengan kru, atau `PUT /orders/:id/crew`) | ORDER_STATUS / order | **in-app saja** |
| 27 | Pesan baru dalam order | Sisi lawan pengirim: client, atau pemilik dan penanggung jawab. Hanya kalau penerima belum punya notifikasi pesan yang belum dibaca untuk order itu | ORDER_MESSAGE / order | **in-app saja**, isi pesan tidak ikut (sesi 10b) |
| 28 | Ulasan baru | P | REVIEW / review | **in-app saja** (sesi 10b) |
| 29 | Balasan ulasan | C | REVIEW / review | **in-app saja** (sesi 10b) |
| – | Verifikasi email, reset password, konfirmasi email baru, pemberitahuan ganti email | Pemilik akun | ACCOUNT / verification_token atau kosong | **email saja**, tidak pernah di-retry |

Notifikasi pesan dalam order (sesi 10b) memakai `type = ORDER_MESSAGE` dan `reference_type = order`, dan hanya dibuat kalau penerima belum punya notifikasi pesan yang belum dibaca untuk order itu (`hasUnreadMessageNotification`). `PATCH /orders/:id/messages/read` ikut menandai notifikasi itu dibaca, sehingga pesan berikutnya memberi notifikasi lagi.

**Waktu di isi notifikasi dan email** ditulis dalam WITA yang mudah dibaca, misalnya `18 Nov 2026 pukul 00.24 WITA`, lewat satu helper (`formatWita`), bukan ISO UTC mentah (sesi 10b, dari uji sandbox 10a). Berlaku juga untuk pesan galat `VERIFICATION_LOCKED` yang ditampilkan frontend.

---

## 8. Strategi Pengujian

| Jenis | Cakupan | Alat |
|---|---|---|
| Unit | Haversine, kalkulasi nominal order dan delta opsi, validator atribut dinamis, `ALLOWED_TRANSITIONS`, pemeriksaan bentrok jadwal | Vitest |
| Integrasi | Endpoint terhadap basis data uji, termasuk transaksi, constraint, dan klaim paralel | Vitest + Supertest |
| Black Box | 127 test case pada 15 modul fungsional (`PPL_A_2305551065_UAS.docx`), ditambah sekitar 85 test case state machine | Manual dan terdokumentasi |
| UAT | 30 responden (15 client, 6 provider, 6 pekerja, 3 admin) menjalankan skenario end-to-end sesuai aktornya, mengisi kuesioner Likert. Lulus kalau minimal kategori Layak pada setiap aspek dan setiap aktor (D85) | Kuesioner |
| Beban normal dan stress | Pencarian listing, webhook pembayaran, klaim Available Now. Beban normal dengan kriteria lulus, stress bertahap tanpa kriteria lulus (Bagian 6.2) | k6 |
| Akurasi intent extraction | 30 sampai 50 skenario percakapan berlabel, target minimal 80 persen (D85) | Skrip evaluasi |

### 8.1 Pemetaan test case state machine

| Jenis | Jumlah |
|---|---|
| Positif, guard terpenuhi | 22 |
| Negatif, guard gagal | 22 |
| Negatif, aktor salah | 18 |
| **Negatif, pekerja salah** (bukan penanggung jawab) | 5 |
| Negatif, transisi ilegal | minimal 10 |
| Operasi non-transisi (ganti penanggung jawab, ubah pendamping) | 8 |

### 8.2 Tujuh skenario negatif yang paling layak ditonjolkan di laporan

1. **Webhook duplikat.** Kirim `invoice.paid` yang sama dua kali. Harapan: ledger hanya bertambah satu baris `ESCROW_HOLD`
2. **Klaim bersamaan.** Dua pekerja mengklaim order Available Now yang sama pada saat bersamaan. Harapan: tepat satu berhasil, yang kalah dapat 409 `ORDER_ALREADY_CLAIMED`. **Wajib integration test yang benar-benar menembakkan dua request paralel**, bukan unit test
3. **Pekerja ganda.** Tugaskan satu pekerja ke dua order in-flight. Harapan: yang kedua ditolak `uniq_inflight_order_per_worker`
4. **Pekerja salah.** Pekerja lain di usaha yang sama menekan Berangkat untuk order yang bukan miliknya. Harapan: 403, bukan berhasil
5. **Harga palsu.** Kirim `total_amount` palsu di body `POST /orders`. Harapan: diabaikan, server menghitung sendiri
6. **Lockout kode.** Masukkan kode verifikasi salah enam kali. Harapan: percobaan keenam ditolak karena lockout, bukan karena kodenya salah
7. **Bentrok jadwal.** Dua order Scheduled dengan rentang beririsan untuk pekerja yang sama. Harapan: yang kedua ditolak 409 `WORKER_SCHEDULE_CONFLICT`. Termasuk kasus batas: berdempetan persis, dan hanya beririsan di buffer

### 8.3 Kueri verifikasi

Dijalankan setelah seeding dan setelah seluruh pengujian, hasilnya masuk Bab IV. Seluruhnya ada di `migration-constraints.sql`.

| Kueri | Memeriksa | Hasil benar |
|---|---|---|
| V1 | Rekonsiliasi ledger terhadap cache saldo | 0 baris |
| V2 | Akurasi validasi geolokasi | tabel hasil |
| V3 | Performa intent extraction per jenis sesi, model, dan jenis intent: latensi Gemini, latensi total per giliran, dan overhead server (rata-rata dan p95). Pesan sebelum klaim dihitung tamu | tabel hasil |
| V4 | Pendapatan platform beserta komposisi nominal, per bulan kalender WITA (sesi 10c) | tabel hasil |
| V5 | Tidak ada pekerja terikat dua pekerjaan | 0 baris |
| V6 | Setiap provider punya pekerja aktif yang bersedia ditugaskan | 0 baris |
| V7 | Tidak ada listing `ACTIVE` tanpa pekerja terpetakan | 0 baris |
| V8 | Tidak ada pendamping yang bentrok dengan order lain | 0 baris |
| V9 | Konversi sesi chat tamu jadi pendaftaran. Klaim oleh akun yang dibuat setelah sesi dimulai dipisah dari akun lama | angka |
| V10 | Usulan taksonomi yang jadi taksonomi resmi | angka |
| V11 | Tidak ada pesan dari bukan peserta order. Penanggung jawab lama yang tercatat `from_worker_id` di riwayat `ASSIGNMENT_CHANGED` tetap pengirim sah (revisi sesi 10b) | 0 baris |
| V12 | Tidak ada listing melebihi batas FAQ | 0 baris |

### 8.4 Kebutuhan data simulasi

Data seed harus menyertakan kombinasi yang memungkinkan skenario di atas dijalankan:

- Minimal satu provider `INDIVIDUAL` (pemilik sekaligus pekerja tunggal)
- Minimal satu provider `BUSINESS` dengan **tiga pekerja** dan pemetaan listing yang tumpang tindih, untuk menguji order paralel dan perebutan
- Satu order dokumentasi acara dengan pendamping, untuk menunjukkan aturan kru
- Listing dengan 2 atribut dan listing dengan 6 atribut, untuk menunjukkan rentang Hybrid Approach
- Listing servis AC dengan `PER_UNIT` plus dua `SELECT` berbayar, sebagai kasus utama test perhitungan harga
- Koordinat client dan pekerja yang menghasilkan check-in lolos maupun gagal

Seluruh kebutuhan di atas dipenuhi skrip `npm run seed:simulasi` (H16): 40 penyedia, 100 pekerja, 130 listing di dua belas sub-kategori, 41 client, dan 293 order di Bali, lewat service layer dengan gateway palsu. Supabase dev diisi dengan skala 0,25 (86 order, D209). Isi data, akun demo, cara menjalankan, reset, dan pemetaan tiap butir di atas ada di `docs/Data-Simulasi.md`.

---

## 9. Milestone Implementasi

Status per 17 November 2026: **Fase 0 sampai Fase 10 selesai.** Evaluasi akurasi intent extraction tiga run (D176) menghasilkan 74,15 persen dengan kegagalan dihitung salah dan 94,0 persen atas skenario yang dijawab, dicatat di register Bagian 4AB. Urutan mengikuti dependency tree, bukan urutan tabel jadwal pada usulan ide.

| Fase | Keluaran backend | Kriteria selesai |
|---|---|---|
| **0. Fondasi** | Monorepo, `prisma migrate`, `migration-constraints.sql`, health check, error handler, logger Pino, validasi env, envelope respons | Kueri verifikasi V1 sampai V12 berjalan tanpa galat, `/health` mengembalikan 200 |
| **1. Auth dan akun** | Register, login, refresh token dengan rotasi, verifikasi email, reset password, ganti email, alamat | Rotasi terbukti mencabut `family_id` saat token lama dipakai ulang. Middleware `requireEmailVerified` aktif |
| **2. Provider dan pekerja** | e-KYC, verifikasi admin, pembuatan wallet dan baris pekerja pemilik, lamaran pekerja, keanggotaan, `accepts_assignments` | Dual-role berjalan. Eksklusivitas keanggotaan terbukti lewat V6. Satu orang tidak bisa aktif di dua usaha |
| **3. Katalog** | Kategori, sub-kategori, atribut dinamis dengan `attribute_role` dan `pricing_mode`, validasi JSONB, usulan taksonomi | Sub-kategori baru beserta atribut berbayar bisa ditambah tanpa migrasi |
| **4. Listing dan pemetaan** | CRUD listing, harga opsi, foto, FAQ, pemetaan pekerja ke listing dari dua arah | Listing tanpa pekerja terpetakan tertahan di `DRAFT`, terbukti lewat V7 |
| **5. Pencarian** | Filter kategori, harga, atribut, lokasi (bounding box lalu Haversine), dan `available_now` turunan | Query plan memakai index, bukan sequential scan. `idx_worker_geo` terpakai |
| **6. Order** | `transitionOrder()`, tiga lapis pemeriksaan, endpoint transisi operasional, penugasan, kru, klaim atomik, cron SLA, Socket.IO, port `PaymentGateway` dengan implementasi palsu (D101) | 22 transisi lulus uji positif dan negatif di tingkat unit. T1 sampai T4, T6 sampai T8, T10, T12, T14, T16, dan T5 lewat gateway palsu lulus end-to-end. Dua klaim paralel menghasilkan tepat satu pemenang |
| **7. Pembayaran** | Invoice Xendit, webhook idempotent dua transaksi, ledger escrow, cron settlement | Webhook duplikat menghasilkan satu `ESCROW_HOLD`. V1 tetap 0 baris. T5 lewat webhook dan T18 lulus end-to-end (D101) |
| **8. Uang lanjutan** | Withdrawal dengan minimum dan admin fee (D84), payout, refund, dispute beserta bukti dan riwayat pesan | Rekonsiliasi ledger tetap 0 baris setelah seluruh skenario. T9, T11, T13, T15, T17, T19 sampai T22 lulus end-to-end (D101) |
| **9. Chatbot** | Sesi tamu dan terdaftar, klaim sesi, personalisasi, structured output Gemini, rate limiting tiga lapis | Intent terekam beserta confidence dan latensi. Batas tamu terbukti menahan pemakaian berlebih |
| **10. Pelengkap** | Review, pesan dalam order, notifikasi email, laporan admin, `platform_settings` | Laporan cocok dengan data transaksi. Pesan hanya bisa dikirim peserta order |

**Kenapa pekerja masuk sedini Fase 2.** Karena hampir seluruh modul di hilirnya bergantung padanya: pemetaan listing (Fase 4), filter `available_now` (Fase 5), dan seluruh transisi pelaksanaan (Fase 6). Menundanya berarti menulis ulang tiga fase.

**Paralel sejak sekarang, jangan menunggu fase mana pun:** pengumpulan 30 sampai 50 skenario percakapan berlabel untuk mengukur akurasi intent extraction (H15). Pekerjaan ini tidak bisa dikebut di bulan kelima, dan tanpa dataset ini tidak ada angka apa pun untuk Bab IV.

---

## 10. Pertanyaan Terbuka

**Tidak ada pertanyaan terbuka per versi 2.6.** Nomor 5 (durasi untuk jasa yang lamanya ditentukan opsi pilihan client) ditutup oleh D100 di register keputusan versi 2.12: durasi melekat pada nilai opsi, dan opsi "Dua Hari" dihapus.

Yang sudah ditutup di register keputusan versi 2.8:

| # | Pertanyaan | Ditutup oleh |
|---|---|---|
| 1 | Revisi dokumen usulan ide (Tabel Aktor Sistem) | A7, tidak direvisi. Perubahan dijelaskan di laporan |
| 1a | Opsi kustom bebas oleh provider | D81, ditolak. Dikukuhkan Pembimbing 1 pada bimbingan 30 September 2026 |
| 1b | Provider membuat sub-kategori sendiri tanpa persetujuan admin | D82, ditolak. Dikukuhkan Pembimbing 1 pada bimbingan 30 September 2026 |
| 2 | Nominal minimum withdrawal dan admin fee | D84: minimum Rp50.000, admin fee flat Rp6.500 |
| 3 | Target angka UAT, akurasi chatbot, dan jumlah concurrent user | D85 |
| 4 | Dasar penetapan komisi 10 persen dan holding window 24 jam | D86 |

**Sudah ditutup sejak versi 1.x:** definisi in-flight (D40), batas bayar mode Scheduled (D43), verifikasi email wajib atau tidak (D62), dan refresh token (D76).

---

## Lampiran A. Ringkasan Kode Error

### A.1 Aturan bisnis

| Kode | HTTP | Arti |
|---|---|---|
| `VALIDATION_ERROR` | 422 | Body atau query tidak lolos validasi Zod |
| `UNAUTHORIZED` | 401 | Token tidak ada atau tidak valid |
| `EMAIL_NOT_VERIFIED` | 403 | Alamat email belum diverifikasi |
| `FORBIDDEN_ACTOR` | 403 | Aktor tidak berhak melakukan transisi |
| `NOT_ASSIGNED_WORKER` | 403 | Pemanggil bukan penanggung jawab order ini |
| `NOT_ORDER_PARTICIPANT` | 403 | Pemanggil bukan peserta percakapan order ini |
| `NOT_FOUND` | 404 | Sumber daya tidak ada atau bukan milik pemanggil |
| `ORDER_TRANSITION_NOT_ALLOWED` | 409 | Transisi tidak ada di tabel transisi |
| `ORDER_ALREADY_CLAIMED` | 409 | Order Available Now sudah diklaim pihak lain |
| `RESPONSE_DEADLINE_PASSED` | 409 | SLA respons sudah lewat |
| `PAYMENT_DEADLINE_PASSED` | 409 | Batas bayar sudah lewat |
| `WORKER_HAS_INFLIGHT_ORDER` | 409 | Pekerja sedang mengerjakan order lain |
| `WORKER_SCHEDULE_CONFLICT` | 409 | Jadwal pekerja bentrok dengan order lain |
| `WORKER_NOT_ASSIGNABLE` | 422 | Keanggotaan tidak aktif atau tidak bersedia ditugaskan |
| `WORKER_NOT_MAPPED_TO_LISTING` | 422 | Pekerja tidak terpetakan ke listing ini |
| `CREW_NOT_ALLOWED_FOR_MODE` | 422 | Pendamping hanya tersedia pada mode Scheduled |
| `PROVIDER_HAS_NO_ACTIVE_WORKER` | 409 | Provider wajib punya minimal satu pekerja aktif yang bersedia ditugaskan |
| `LISTING_HAS_NO_WORKER` | 409 | Listing tidak bisa diaktifkan tanpa pekerja terpetakan |
| `LISTING_NOT_AVAILABLE` | 409 | Listing tidak aktif, tidak ada pekerja idle, atau lokasi layanan di luar radius usaha (D106). Sebabnya di `details[{ path: "reason" }].value` (D385) |
| `LISTING_HAS_ACTIVE_ORDERS` | 409 | Listing masih punya order berstatus `PENDING_ACCEPTANCE` sampai `AWAITING_VERIFICATION`, jadi belum bisa dihapus (D105) |
| `ORDER_ALREADY_PAID` | 409 | Order sudah punya pembayaran lunas |
| `MESSAGE_WINDOW_CLOSED` | 409 | Di luar masa aktif pesan dalam order, termasuk saat DISPUTED |
| `REVIEW_NOT_ALLOWED` | 409 | Order belum pernah mencapai COMPLETED (sesi 10b) |
| `REVIEW_WINDOW_CLOSED` | 409 | Sudah lewat `review_window_days` sejak `completed_at` (sesi 10b) |
| `REVIEW_ALREADY_EXISTS` | 409 | Order ini sudah punya review, dan review tidak bisa diubah (sesi 10b) |
| `REVIEW_ALREADY_REPLIED` | 409 | Review sudah dibalas penyedia, balasan hanya sekali (sesi 10b) |
| `SETTING_CONFLICTS_WITH_DATA` | 409 | Parameter diturunkan di bawah data yang sudah ada, misalnya `listing_faq_max_items` di bawah FAQ aktif terbanyak (sesi 10c) |
| `DISPUTE_ALREADY_EXISTS` | 409 | Satu order hanya boleh punya satu dispute |
| `DISPUTE_WINDOW_CLOSED` | 409 | Sudah melewati `settlement_due_at` |
| `DISPUTE_STATE_CONFLICT` | 409 | Review bukan dari OPEN, putusan bukan dari UNDER_REVIEW, atau bukti untuk sengketa yang sudah diputus |
| `DISPUTE_EVIDENCE_LIMIT_REACHED` | 409 | Pihak itu sudah mengunggah 5 bukti untuk sengketa ini (D148) |
| `ATTRIBUTE_VALIDATION_FAILED` | 422 | Atribut listing tidak sesuai definisi sub-kategori |
| `OPTION_NOT_OFFERED` | 422 | Opsi yang dipilih tidak dilayani penyedia ini |
| `UNSUPPORTED_FILE_TYPE` | 422 | Berkas bukan JPEG, PNG, atau PDF menurut magic bytes |
| `STORAGE_UPLOAD_FAILED` | 502 | Supabase Storage gagal menerima berkas |
| `CHECKIN_OUT_OF_RADIUS` | 422 | Jarak melebihi radius toleransi |
| `VERIFICATION_CODE_INVALID` | 422 | Kode salah |
| `VERIFICATION_CODE_EXPIRED` | 422 | Kode kedaluwarsa |
| `VERIFICATION_LOCKED` | 429 | Terkunci setelah percobaan melebihi batas |
| `INSUFFICIENT_BALANCE` | 422 | Saldo available tidak cukup |
| `WITHDRAWAL_BELOW_MINIMUM` | 422 | Nominal withdrawal di bawah `withdrawal_min_amount`, atau `net_amount` tidak positif (D84) |
| `REFUND_STATE_CONFLICT` | 409 | Refund tidak bisa diselesaikan manual atau disinkronkan dari statusnya sekarang (D140, D145) |
| `WITHDRAWAL_STATE_CONFLICT` | 409 | Reject selain dari REQUESTED, atau approve dari status selain REQUESTED dan APPROVED |
| `TOKEN_INVALID` | 422 | Token verifikasi tidak dikenali |
| `TOKEN_EXPIRED` | 422 | Token verifikasi kedaluwarsa |
| `TOKEN_ALREADY_USED` | 422 | Token verifikasi sudah dipakai |
| `TAXONOMY_REQUEST_LIMIT` | 429 | Melewati batas usulan aktif per provider |
| `TAXONOMY_REQUEST_STATE_CONFLICT` | 409 | Usulan yang sudah diputus diputus lagi |
| `GUEST_CHAT_LIMIT_REACHED` | 429 | Sesi chatbot tamu melewati batas pesan |
| `CHAT_SESSION_ENDED` | 409 | Sesi chat tamu sudah berakhir atau kedaluwarsa, atau sesi terdaftar yang sudah berakhir dikirimi pesan (D162) |
| `CHAT_SESSION_ALREADY_CLAIMED` | 409 | Sesi chat tamu sudah diklaim, termasuk oleh akun yang sama |
| `RATE_LIMIT_EXCEEDED` | 429 | Melewati batas permintaan |
| `GEMINI_UNAVAILABLE` | 502 | Gemini API gagal merespons, termasuk setelah satu kali retry untuk galat 5xx (D165) |
| `PAYMENT_GATEWAY_ERROR` | 502 | Xendit gagal merespons |
| `EMAIL_DELIVERY_FAILED` | 502 | SMTP gagal, dicatat tapi tidak membatalkan operasi |
| `CHATBOT_TEMPORARILY_UNAVAILABLE` | 503 | Rem global harian chatbot tamu aktif |

### A.2 Lapisan infrastruktur

Tidak menyangkut aturan bisnis, dibentuk oleh middleware bersama pada Fase 0.

| Kode | HTTP | Arti |
|---|---|---|
| `INVALID_JSON` | 400 | Body bukan JSON yang sah. Masalah bentuk dibalas 400, bukan 422 |
| `PAYLOAD_TOO_LARGE` | 413 | Body melewati batas 1 MB |
| `CORS_ORIGIN_NOT_ALLOWED` | 403 | Origin tidak ada di whitelist |
| `SERVICE_UNAVAILABLE` | 503 | Dependensi wajib tidak dapat dihubungi. Dipakai `GET /health` saat basis data mati |
| `INTERNAL_ERROR` | 500 | Error tidak tertangani. Pesan ke client selalu generik, stack trace hanya masuk log Pino |

---

## Lampiran B. Riwayat Revisi

| Versi | Tanggal | Perubahan |
|---|---|---|
| 1.0 | 18 September 2026 | Versi awal. Disusun dari register keputusan D1 sampai D30, state machine order, dan skema basis data 25 tabel |
| 1.1 | 18 September 2026 | Definisi in-flight (H4) difinalkan menjadi predikat gabungan status dan mode |
| 1.2 | 18 September 2026 | Lampiran kode error lapisan infrastruktur ditambahkan |
| **2.0** | **30 September 2026** | **Tulis ulang penuh.** Menyesuaikan D31 sampai D79: tenaga kerja sebagai entitas dengan akun sendiri, pemetaan pekerja ke listing, penerimaan order per mode dengan klaim atomik, kru order, atribut berbayar dan penamaan nominal baru, usulan taksonomi, notifikasi email dan verifikasi akun, refresh token, chatbot tamu, FAQ listing, serta pesan dalam order. Skema jadi 34 tabel dan 35 enum. Tujuan bertambah jadi tujuh dengan masuknya O5 penugasan tenaga kerja. Seluruh milestone direset ke belum dikerjakan |
| 2.1 | 30 September 2026 | Pola unggah berkas dipisah per sifat (D80). Dokumen e-KYC dan bukti dispute jadi multipart lewat API dengan validasi magic bytes, foto listing tetap signed URL. Kontrak dua endpoint unggah ditambahkan di Bagian 4.4, cron pembersih berkas yatim, tiga parameter sistem, aturan mengikat nomor 13 |
| 2.2 | 15 Oktober 2026 | Sinkron dengan register keputusan versi 2.8 (D81 sampai D86). Pertanyaan terbuka di Bagian 10 seluruhnya ditutup. Target UAT, akurasi, beban normal, dan stress di Bagian 1.3, 6.2, dan 8. Kontrak withdrawal dengan minimum dan admin fee, dua parameter sistem, kode error `WITHDRAWAL_BELOW_MINIMUM`. Dua non-goal baru. Status milestone diperbarui |
| 2.3 | 21 Oktober 2026 | Sinkron dengan register keputusan versi 2.9. Sumber snapshot durasi dari kolom listing (D90), rentang atribut 2 sampai 6, kode error `TAXONOMY_REQUEST_STATE_CONFLICT`, satu pertanyaan terbuka soal durasi yang ditentukan opsi, status milestone Fase 0 sampai 3 selesai |
| 2.4 | 22 Oktober 2026 | Sinkron dengan register keputusan versi 2.10. Dua endpoint baca listing provider (D91), status milestone Fase 0 sampai 4 selesai |
| 2.5 | 22 Oktober 2026 | Arti filter lokasi pencarian (D98) dan status online `available_now` dari memori proses (D99) |
| 2.6 | 31 Oktober 2026 | Sinkron dengan register keputusan versi 2.12. Snapshot durasi dari nilai opsi (D100), pertanyaan terbuka nomor 5 ditutup, status milestone Fase 0 sampai 5 selesai. Pembagian transisi antar fase, port `PaymentGateway`, endpoint simulasi pembayaran, dan kriteria milestone Fase 6 sampai 8 (D101). Tabel `order_offers`, endpoint `decline-offer`, dan T2 hanya oleh pemilik (D102) |
| 2.7 | 7 November 2026 | Sinkron dengan register keputusan versi 2.13. Invoice gagal saat T1 (D104) di Bagian 6.4, kode error `LISTING_HAS_ACTIVE_ORDERS` (D105), dan aturan pembuatan order (D106) di kontrak `POST /orders` |
| 2.8 | 8 November 2026 | Sinkron dengan register keputusan versi 2.14. Radius Available Now dari posisi pekerja (D107), H28 menghitung ACCEPTED dan PAID (D108), event `order:join` (D109), dan endpoint `/dev/workers/presence` (H92) |
| 2.9 | 9 November 2026 | Sinkron dengan register keputusan versi 2.15. Langkah verify di Bagian 4.4 mengikuti D110 dan D114, endpoint `POST /orders/:id/verification-code` (D111), relay lokasi (D112), dan nama parameter radius check-in `geolocation_radius_meters` |
| 2.10 | 9 November 2026 | Sinkron dengan register keputusan versi 2.16. Fase 0 sampai 6 selesai. Guard deadline pada `decline-offer` (D115), notifikasi SLA miss (D116) di cron, dan dua endpoint pemicu cron di router dev |
| 2.11 | 9 November 2026 | Sinkron dengan register keputusan versi 2.17. Batas `forgot-password` per email (D118) di Bagian 5.5 dan env `TRUST_PROXY` (D117) di Bagian 5.6 |
| 2.12 | 10 November 2026 | Sinkron dengan register keputusan versi 2.18. Perilaku webhook invoice untuk pembayaran telat, selisih nominal, dan EXPIRED (D119, D120, D122), serta pemrosesan ulang event FAILED di cron pemulihan (D121) |
| 2.13 | 10 November 2026 | Sinkron dengan register keputusan versi 2.19. Aturan `GET` dan `POST /orders/:id/payment` (D123, D124) |
| 2.14 | 10 November 2026 | Sinkron dengan register keputusan versi 2.20. Pencarian payment untuk invoice yatim di webhook (D125) |
| 2.15 | 10 November 2026 | Sinkron dengan register keputusan versi 2.21. Langkah webhook invoice untuk SETTLED (D127), bayar dobel (D126), dan balasan 5xx sebelum kunci (D128) |
| 2.16 | 11 November 2026 | Sinkron dengan register keputusan versi 2.22. Fase 0 sampai 7 selesai. Endpoint wallet dimajukan ke Fase 7 (D129), dan router dev menerima `settlement_due_at` serta job `settlement` dan `webhook-recovery` |
| 2.17 | 13 November 2026 | Sinkron dengan register keputusan versi 2.24. Uang bergerak di enam transisi (D132), dan pembalikan withdrawal beserta idempotency payout (D134) |
| 2.18 | 14 November 2026 | Sinkron dengan register keputusan versi 2.25. Pencocokan webhook refund dan payout lewat `reference_id` (D136, D137) |
| 2.19 | 14 November 2026 | Sinkron dengan register keputusan versi 2.26. Respons approve withdrawal (D138, D139) dan kode error `WITHDRAWAL_STATE_CONFLICT` |
| 2.20 | 15 November 2026 | Sinkron dengan register keputusan versi 2.27. Endpoint admin refund dan sync (D140, D142, D145), dan kode error `REFUND_STATE_CONFLICT` |
| 2.21 | 15 November 2026 | Sinkron dengan register keputusan versi 2.28. Fase 0 sampai 8 selesai. Dua kode error sengketa (D148) |
| 2.22 | 15 November 2026 | Sinkron dengan register keputusan versi 2.29. Alur pesan chatbot menurut jenis intent (D151, D152), parameter `guest_chat_session_hours` (D155), dan hari kalender rem global (D154) |
| 2.23 | 15 November 2026 | Sinkron dengan register keputusan versi 2.30. Nilai `guest_chat_daily_global_limit` 250 (D160) dan model Gemini (D159) |
| 2.24 | 16 November 2026 | Sinkron dengan register keputusan versi 2.31. Urutan batas tamu (D163, D164), header `X-Guest-Token`, dan kode error `CHAT_SESSION_ENDED` (D162) |
| 2.25 | 16 November 2026 | Sinkron dengan register keputusan versi 2.32. Retry 5xx Gemini (D165) dan saran templat hasil kosong (D166) |
| 2.26 | 16 November 2026 | Sinkron dengan register keputusan versi 2.33 (D167 sampai D175). Alur klaim sesi dan kode error `CHAT_SESSION_ALREADY_CLAIMED`, isi dan pemakaian `personalization_snapshot`, kolom V3 dan V9 |
| 2.27 | 17 November 2026 | Sesi 10a. Respons tiga endpoint notifikasi, tabel event notifikasi (Bagian 7.3), aturan cron retry email (whitelist `reference_type`, render ulang, PENDING yatim 15 menit, klaim bersyarat), payload `notification:new`, dan makna `email_retry_max_attempts`. Menunggu pencatatan usulan D182 sampai D186 di register |
| 2.28 | 17 November 2026 | Sesi 10b. Kontrak pesan dalam order dengan tabel masa aktif per status (DISPUTED read-only), kontrak review dan balasan, dua endpoint admin review, parameter `review_window_days`, baris 27 sampai 29 tabel event (in-app saja), revisi V11, empat kode error review, cron retry dengan batas umur 24 jam dan backoff, format waktu WITA, dan tanggal `order_number` per hari WITA. Menunggu pencatatan usulan D187 sampai D197 dan H117 di register |
| 2.29 | 17 November 2026 | Sesi 10c. Rentang parameter dan empat kunci yang tidak dibaca server (Bagian 3.5), kontrak `GET` dan `PATCH /admin/settings`, kontrak empat laporan admin beserta aturan periode per kejadian, V4 per bulan WITA (H121), kode error `SETTING_CONFLICTS_WITH_DATA`, dan status Fase 10 selesai. Menunggu pencatatan usulan D198 sampai D203 di register |
| 2.30 | 17 November 2026 | Sesi data simulasi (H16). Bagian 8.4 merujuk `docs/Data-Simulasi.md`, dan baris pengujian beban di Bagian 2.4 menyebut data massal hanya di basis data lokal. Menunggu pencatatan usulan D204 sampai D208 di register |
| 2.31 | 29 November 2026 | Filter `status` di `GET /orders` menerima beberapa status (D280, register v2.59) |
| 2.32 | 29 November 2026 | Sesi pra-W3d (register v2.61): `refund` dan `late_payment` di `OrderDto` (D290), URL kembali invoice (D291), `actor` di `order:status_changed` (H170), label "Komplain dibuka" (D292) |
| 2.33 | 29 November 2026 | `review` di `OrderDto` (D293, register v2.62) |
| 2.34 | 30 November 2026 | Sesi pra-W5 (register v2.63): akses baca pendamping (D300), `GET /orders/:id/offers` (D301), format `service_address` (D302) |
| 2.35 | 30 November 2026 | `client_name` di `OrderDto` dan event `order:created` (D314, register v2.64) |
| 2.36 | 1 Desember 2026 | `GET /settings` publik dan `order_number` di ledger (D332, register v2.67) |
| 2.37 | 1 Desember 2026 | Baris `GET /admin/provider-applications/:id` yang sudah ada di kode (register v2.68) |
| 2.38 | 2 Desember 2026 | `GET /admin/catalog` (D342), `review.is_visible` di `OrderDto` (D345), deskripsi antrean usulan disesuaikan dengan kode (register v2.69) |
| 2.39 | 6 Desember 2026 | Urutan foto dan foto utama (D356), `listing_faq_max_items` publik (D357), penangguhan jasa hanya oleh admin (H222), detail publik dan pemesanan menolak jasa di jenis jasa nonaktif (H223), register v2.71 |
| 2.40 | 6 Desember 2026 | Syarat email terverifikasi dan body lamaran pekerja, `GET /workers/me/orders` ditandai tidak diimplementasikan (register v2.72). Celah dari W4c dicatat sebagai hutang: kode galat `WORKER_MEMBERSHIP_CONFLICT`, `PROVIDER_STATE_CONFLICT`, `TAXONOMY_REQUEST_STATE_CONFLICT` belum ada di tabel galat, body `taxonomy-requests` belum dirinci, dan penolakan mengeluarkan pekerja yang memegang pesanan berjalan belum tertulis |
| 2.41 | 6 Desember 2026 | `recipient_role` di butir notifikasi dan payload `notification:new`, notifikasi ulasan merujuk pesanan (D369, D370, register v2.73) |
| 2.42 | 7 Desember 2026 | Pembatas baru di 5.5 (D376, D377, D378), signed URL foto khusus penyedia VERIFIED dengan `content_type` dan pemeriksaan isi berkas saat dicatat (D379), env `RATE_LIMIT_PROFILE` (D380), `details[].value` dan `verification_attempts_left` (D385), `display_name` penyedia di kartu dan detail jasa (D382), `attribute_label` di usulan (D384), klaim ulang Asisten 200 (D383). Register v2.74 |
| 2.43 | 13 Desember 2026 | Catatan koneksi pooler Supabase di 2.4: `connection_limit=8&pool_timeout=20` (D414, register v2.78) |
| 2.44 | 15 Desember 2026 | Filter `provider_id` di `GET /listings` (D422, register v2.80) |
| 2.45 | 20 Desember 2026 | Koneksi Supabase di 2.4: runtime lewat pooler mode transaksi 6543, migrasi lewat `MIGRATE_DATABASE_URL` 5432 (D432, register v2.81) |
