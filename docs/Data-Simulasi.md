# Data Simulasi (H16)

Panduan skrip `apps/api/scripts/seed-simulasi.ts`. Skrip ini mengisi basis data dengan data karangan berlatar Bali untuk tiga keperluan:

1. **Pengerjaan frontend.** Halaman pencarian, detail listing, dan dashboard terisi.
2. **Stress test k6 (D85).** Ada mode `--bulk` khusus basis data lokal.
3. **UAT dengan 30 responden (D85).**

Keputusan yang terkait panduan ini adalah D204 sampai D209, tercatat di register Bagian 4AH dan 4AI.

Jumlah di bawah adalah jalan penuh. Supabase dev saat ini diisi dengan `--skala 0.25 --foto-maks 1` (D209): 86 order (73 riwayat dan 13 order hidup), 130 foto, 38 review, dan 5 withdrawal. Penyedia, pekerja, listing, dan client tetap sama.

---

## 1. Isi data

| Jenis | Jumlah | Keterangan |
|---|---|---|
| Penyedia | 40 | 26 usaha (BUSINESS) dengan 2 sampai 6 pekerja, 14 perorangan (INDIVIDUAL). Seluruhnya VERIFIED tanpa dokumen e-KYC |
| Pekerja | 100 | Termasuk pemilik (D33). Pada usaha dengan 4 pekerja atau lebih, pemilik `accepts_assignments = false` dan tidak dipetakan, karena pemiliknya tidak turun ke lapangan |
| Listing | 130 | Keduabelas sub-kategori Lampiran B terisi, masing-masing 1 sampai 3 foto. Sekitar separuhnya punya FAQ |
| Client | 41 | `demo.client` dan `klien.01` sampai `klien.40`. Seluruhnya punya alamat Rumah, seperempatnya juga alamat Kantor |
| Order riwayat | 280 | Tersebar di 60 hari terakhir, lebih rapat di minggu-minggu terakhir |
| Order hidup | 13 | Bertanggal saat skrip dijalankan (Bagian 4) |
| Review | 154 | 71 di antaranya sudah dibalas penyedia |
| Withdrawal | 5 | 3 COMPLETED, 1 REQUESTED milik `demo.usaha`, 1 REJECTED |
| Admin | 1 + 3 | `demo.admin`, ditambah `uat-admin-01` sampai `uat-admin-03` |

Status akhir order riwayat:

| Status | Jumlah |
|---|---|
| SETTLED | 216 |
| CANCELLED | 15 |
| EXPIRED | 16 |
| REJECTED | 12 |
| REFUNDED | 11 |
| PAYMENT_EXPIRED | 10 |

Rincian per kasus:

- **SETTLED (216)** terdiri atas 210 order normal, 3 sengketa RELEASE, dan 3 sengketa PARTIAL.
- **CANCELLED (15)** dibatalkan sebelum bayar: 10 oleh client, 5 oleh penyedia.
- **EXPIRED (16)** terdiri atas 10 order Scheduled dan 6 order Available Now. Sebagian yang Available Now kedaluwarsa karena semua penerima tawaran menolak.
- **REFUNDED (11)** terdiri atas 8 order yang dibatalkan setelah bayar dan 3 sengketa REFUND.

**Wilayah.** Titik jangkar berada di permukiman Denpasar, Badung selatan, dan Gianyar:

- Denpasar: Renon, Sanur, Panjer, Sesetan, Sidakarya, Teuku Umar, Gatot Subroto, Padangsambian
- Badung selatan: Kuta, Tuban, Legian, Seminyak, Kerobokan, Canggu, Dalung, Jimbaran, Nusa Dua
- Gianyar: Ubud, Peliatan, Mas, Sayan, Sukawati

Untuk titik di pesisir, jangkarnya dipilih sekitar 800 m ke darat dari garis pantai, dan setiap titik digeser acak paling jauh 400 m. `service_radius_km` acak antara 5 dan 25 km, jadi cakupan penyedia saling tumpang tindih.

**Harga.** Harga dasar diambil dari rentang `suggested_price_min` sampai `suggested_price_max` Lampiran B. Delta opsi diambil dari "contoh delta" Lampiran B, divariasikan ±20%, lalu dibulatkan ke Rp5.000. Lampiran B tidak mencantumkan delta untuk tiga kelompok opsi berikut, jadi nilainya diperkirakan dari rentang sub-kategori yang sama:

- `tambahan` dokumentasi acara (B.6)
- `tambahan` servis AC (B.10)
- tipe mesin servis mesin cuci (B.12)

Riset harga pasaran beserta sumbernya untuk Bab IV masih pekerjaan terpisah (register, Langkah Berikutnya nomor 4).

**Kebutuhan PRD Backend 8.4** terpenuhi sebagai berikut:

| Kebutuhan | Di data simulasi |
|---|---|
| Provider INDIVIDUAL | 14 penyedia, contohnya Rias Ayu Sari (`demo.perorangan`) |
| BUSINESS tiga pekerja dengan pemetaan tumpang tindih | Teknik Panjer Mandiri, Listrik Dewata, Canggu Cool AC, dan lainnya. Setiap listing usaha dilayani 2 sampai 3 pekerja, dan setiap pekerja melayani lebih dari satu listing |
| Order dokumentasi acara dengan pendamping | Order hidup "PAID besok" milik `demo.client` (penanggung jawab `demo.pekerja`, pendamping `demo.pendamping`), ditambah sekitar separuh order dokumentasi di riwayat |
| Listing 2 atribut dan 6 atribut | Ganti oli (B.3) dan foto prewedding (B.5) |
| Servis AC dengan PER_UNIT ditambah dua SELECT berbayar | Seluruh listing servis AC: `jumlah_unit`, `jenis_pekerjaan`, `kapasitas_pk`. Listing pertama tiap penyedia melayani seluruh opsinya |
| Check-in lolos dan gagal | Sekitar 20% order yang dikerjakan punya percobaan pertama 300 sampai 500 m meleset. V2 mencatat 262 percobaan, 36 di antaranya gagal |

### Penyedia

Jumlah ulasan dan order selesai di tabel ini berasal dari jalan normal di `jasana_test`. Hasilnya sama setiap kali skrip dijalankan (Bagian 6).

| Penyedia | Tipe | Wilayah | Radius km | Pekerja | Listing | Rating (ulasan) | Selesai |
|---|---|---|---|---|---|---|---|
| Dingin Jaya Teknik | Usaha | Renon | 21 | 6 | AC ×2, listrik, mesin cuci | 3,86 (7) | 7 |
| Sejuk Bali Service | Usaha | Kuta | 12 | 4 | AC ×3, listrik, mesin cuci | 4,40 (5) | 8 |
| Teknik Panjer Mandiri | Usaha | Panjer | 7 | 3 | AC, listrik, mesin cuci | 3,67 (3) | 6 |
| Listrik Dewata | Usaha | Gatot Subroto | 21 | 3 | listrik ×2, AC ×2, mesin cuci | 4,10 (10) | 18 |
| Ubud Elektrik | Usaha | Ubud | 23 | 2 | listrik, AC, mesin cuci | 4,33 (6) | 6 |
| Canggu Cool AC | Usaha | Canggu | 22 | 3 | AC ×2, listrik | 4,00 (10) | 16 |
| Rumah Mesin Cuci Sesetan | Usaha | Sesetan | 21 | 2 | mesin cuci ×2, AC, listrik | 4,14 (7) | 9 |
| Jimbaran Teknik | Usaha | Jimbaran | 10 | 4 | AC, listrik, mesin cuci | 3,82 (11) | 13 |
| Nusa Dua Servis | Usaha | Nusa Dua | 6 | 3 | AC ×2, listrik, mesin cuci | belum ada | 1 |
| Bli Komang Listrik | Perorangan | Kerobokan | 7 | 1 | listrik, AC | 4,50 (2) | 4 |
| Pak Ketut Servis AC | Perorangan | Teuku Umar | 10 | 1 | AC ×2 | 3,25 (4) | 6 |
| Wayan Teknisi Rumah | Perorangan | Mas | 8 | 1 | mesin cuci, listrik | 5,00 (1) | 1 |
| Kilap Mobil Bali | Usaha | Sanur | 18 | 5 | cuci mobil ×3, oli, motor | 4,20 (5) | 7 |
| Seminyak Car Wash | Usaha | Seminyak | 14 | 4 | cuci mobil ×3 | 4,00 (1) | 4 |
| Bengkel Panggilan Sesetan | Usaha | Sidakarya | 22 | 3 | motor ×2, oli | 4,50 (4) | 5 |
| Motor Sehat Denpasar | Usaha | Gatot Subroto | 22 | 4 | motor ×2, oli | 3,50 (2) | 3 |
| Cuci Bersih Kuta | Usaha | Tuban | 8 | 3 | cuci mobil ×3, motor | 4,20 (5) | 8 |
| Ubud Moto Care | Usaha | Peliatan | 5 | 2 | motor, cuci mobil | 4,25 (4) | 4 |
| Jimbaran Auto Clean | Usaha | Jimbaran | 14 | 2 | cuci mobil ×2, oli, motor | 3,67 (3) | 3 |
| Legian Motor Service | Usaha | Legian | 7 | 3 | motor ×2, cuci mobil | 3,75 (4) | 7 |
| Bli Made Cuci Mobil | Perorangan | Dalung | 6 | 1 | cuci mobil ×2 | 3,00 (1) | 1 |
| Gede Servis Motor | Perorangan | Padangsambian | 14 | 1 | motor ×2, oli | 3,60 (5) | 6 |
| Putu Cuci Mobil | Perorangan | Nusa Dua | 13 | 1 | cuci mobil | 4,50 (2) | 3 |
| Lensa Dewata Production (`demo.usaha`) | Usaha | Renon | 15 | 4 | dokumentasi ×2, prewedding, foto produk | 4,60 (10) | 15 |
| Kanvas Prewedding Bali | Usaha | Ubud | 10 | 3 | prewedding ×2, dokumentasi ×2 | 3,67 (3) | 4 |
| Sanur Foto Studio | Usaha | Sanur | 21 | 3 | dokumentasi ×2, foto produk, prewedding | 3,00 (1) | 2 |
| Seminyak Visual | Usaha | Seminyak | 5 | 4 | dokumentasi ×2, prewedding ×2 | 5,00 (2) | 3 |
| Cerita Cahaya | Usaha | Kerobokan | 22 | 2 | dokumentasi, prewedding, foto produk | 4,00 (4) | 6 |
| Komang Foto | Perorangan | Panjer | 6 | 1 | foto produk, dokumentasi | 3,50 (4) | 8 |
| Ayu Lens | Perorangan | Sayan | 21 | 1 | prewedding, foto produk | 5,00 (1) | 1 |
| Rias Ayu Sari (`demo.perorangan`) | Perorangan | Renon | 12 | 1 | MUA acara ×2, pengantin | 4,33 (6) | 8 |
| Sanggar Rias Puspa | Usaha | Sesetan | 25 | 4 | pengantin ×2, MUA acara ×2, potong rambut | 4,60 (5) | 6 |
| Glow Bali MUA | Usaha | Seminyak | 21 | 3 | MUA acara ×2, pengantin ×2, potong rambut | 3,40 (5) | 7 |
| Potong Rambut Keliling Denpasar | Usaha | Teuku Umar | 17 | 4 | potong rambut ×3, MUA acara | 4,00 (2) | 4 |
| Ubud Beauty Home | Usaha | Ubud | 25 | 3 | MUA acara ×2, pengantin, potong rambut | 4,40 (5) | 6 |
| Dewi MUA | Perorangan | Kuta | 13 | 1 | MUA acara ×3, potong rambut | 4,00 (2) | 4 |
| Kadek Barber Panggilan | Perorangan | Canggu | 6 | 1 | potong rambut ×2 | 4,00 (1) | 1 |
| Luh Rias Pengantin | Perorangan | Sukawati | 22 | 1 | pengantin ×2 | belum ada | 0 |
| Nyoman Cukur Rumahan | Perorangan | Jimbaran | 16 | 1 | potong rambut ×2 | 3,00 (1) | 1 |
| Sinta Makeup | Perorangan | Sanur | 21 | 1 | MUA acara ×2, potong rambut | belum ada | 0 |

Beberapa penyedia sengaja belum punya ulasan, supaya keadaan "penyedia baru" juga tampil di UI.

### Listing per sub-kategori

| Sub-kategori | Listing | Mode |
|---|---|---|
| Servis AC | 18 | Keduanya |
| Cuci Mobil Panggilan | 16 | Keduanya |
| Makeup Artist Acara | 14 | Scheduled |
| Potong Rambut Panggilan | 12 | Keduanya |
| Servis Motor Panggilan | 12 | Keduanya |
| Tukang Listrik | 12 | Keduanya |
| Dokumentasi Acara | 10 | Scheduled |
| Servis Mesin Cuci | 10 | Scheduled |
| Makeup Pengantin | 8 | Scheduled |
| Foto Prewedding | 8 | Scheduled |
| Ganti Oli Panggilan | 5 | Keduanya |
| Foto Produk | 5 | Scheduled |

Untuk sub-kategori yang mendukung kedua mode, sekitar 60% listing menerima Available Now. Sisanya Scheduled saja.

---

## 2. Akun demo

Seluruh akun simulasi memakai password **`Simulasi-Jasana-2026`** dan sudah terverifikasi emailnya.

| Peran | Email | Isi |
|---|---|---|
| Client | `demo.client@sim.jasana.test` | Riwayat tiap status terminal ditambah order hidup (Bagian 4). Punya alamat Renon dan Kuta |
| Pemilik perorangan | `demo.perorangan@sim.jasana.test` | Rias Ayu Sari, MUA di Renon. Punya satu order ACCEPTED dan satu COMPLETED |
| Pemilik usaha | `demo.usaha@sim.jasana.test` | Lensa Dewata Production, dokumentasi acara di Renon, 4 pekerja. Menyetujui lamaran pekerja responden UAT |
| Pekerja | `demo.pekerja@sim.jasana.test` | Penanggung jawab order IN_PROGRESS dan order PAID besok di Lensa Dewata |
| Pendamping | `demo.pendamping@sim.jasana.test` | Pendamping order dokumentasi PAID besok. Tidak punya hak transisi |
| Admin | `demo.admin@sim.jasana.test` | Admin demo yang memutus sengketa dan withdrawal di riwayat |
| Admin UAT | `uat-admin-01@uat.jasana.test` sampai `uat-admin-03@uat.jasana.test` | Untuk tiga responden admin (D85). Dibuat sekali dan **tidak pernah dihapus reset** |

Akun lain dengan password yang sama:

- `pemilik.<kunci>@sim.jasana.test`, contohnya `pemilik.dingin-jaya`
- `pekerja.<kunci>.<n>@sim.jasana.test`
- `klien.01@sim.jasana.test` sampai `klien.40@sim.jasana.test`

**Responden UAT.** Responden client, penyedia, dan pekerja mendaftar sendiri, karena alur pendaftaran, e-KYC, dan lamaran memang bagian dari yang diuji. Responden pekerja melamar ke **Lensa Dewata Production**, lalu lamarannya disetujui lewat akun `demo.usaha`.

---

## 3. Cara menjalankan

Prasyarat:

- Migrasi sudah diterapkan ke basis data tujuan.
- `.env` berisi `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY`, dan bucket publik `listing-photos` sudah ada.
- `VERIFICATION_CODE_AES_KEY` di `.env` harus sama dengan milik server yang akan membaca datanya. Kalau berbeda, kode verifikasi order AWAITING_VERIFICATION tidak bisa dibuka server.

| Perintah | Hasil |
|---|---|
| `npm run seed:simulasi -- --dry-run` | Mencetak host tujuan, rencana jumlah data, jumlah akun simulasi yang sudah ada, relasi data asing (kalau ada), dan daftar akun demo. Tidak menulis apa pun |
| `npm run seed:simulasi` | Reset, lalu membangun ulang seluruh data simulasi. Langsung jalan hanya kalau host-nya `localhost` dan nama basis datanya memuat `test` |
| `npm run seed:simulasi -- --confirm-host <host>` | Sama, untuk host lain (Supabase dev). `<host>` wajib sama persis dengan host yang dicetak `--dry-run` |
| `npm run seed:simulasi -- --reset [--confirm-host <host>]` | Hanya menghapus data simulasi beserta berkas fotonya |
| `npm run seed:simulasi -- --bulk <N>` | Jalan normal, lalu menambah N penyedia massal (Bagian 7). Hanya untuk basis data lokal |
| `... --skala <0 sampai 1>` | Jumlah tiap jenis order riwayat dikali skala, minimal 1 per jenis. Order hidup tidak ikut dikecilkan (D209) |
| `... --foto-maks <1 sampai 3>` | Paling banyak sekian foto per listing, bawaannya 3 (D209) |

Sifat skrip:

- **Host selalu dicetak lebih dulu.** Target yang tidak dikenali ditolak sebelum ada koneksi, begitu juga `NODE_ENV=production`.
- **Tidak ada email sungguhan.** Skrip memaksa `NODE_ENV=test` (mailer `jsonTransport`), `PAYMENT_GATEWAY=fake`, dan `LLM_GATEWAY=fake`. Notifikasi email tercatat SENT, jadi cron retry server dev tidak mengirimnya ulang.
- **Uang selalu lewat service layer.** Order, pembayaran, ledger, refund, sengketa, review, dan withdrawal dibuat lewat service dengan gateway palsu. Penyedia, pekerja, dan wallet di-insert langsung (pola seed Fase 6), sedangkan listing dibuat lewat `listings.service`.
- **Durasi.** Sekitar 4 sampai 5 menit ke `jasana_test` lokal. Ke Supabase dev lebih lama karena setiap transaksi menyeberang jaringan, perkiraannya 15 sampai 25 menit.
- **Hentikan server dev selama seed berjalan.** Kalau server menyala, cron T3, T6, dan T18 bisa ikut menyapu order yang sedang disusun skrip, lalu skrip berhenti di tengah jalan.

Setelah selesai, jalankan `npm run db:verify`. V1, V5 sampai V8, V11, dan V12 harus nol baris.

---

## 4. Order hidup dan masa berlakunya

Order hidup bertanggal saat skrip dijalankan, jadi sebagian berubah sendiri lewat cron server. Durasi di tabel memakai nilai bawaan `platform_settings`.

| Order | Akun | Berubah sendiri? |
|---|---|---|
| PENDING_ACCEPTANCE Scheduled, dokumentasi 3 hari lagi pukul 10.00 WITA | `demo.client`, menunggu `demo.usaha` | Ya. Menjadi EXPIRED setelah 24 jam (`scheduled_approval_hours`) |
| PENDING_ACCEPTANCE Available Now, servis AC, dua pekerja ditawari dan satu menolak | `demo.client`, Dingin Jaya Teknik | Ya. Menjadi EXPIRED sekitar 5 menit (`available_now_response_minutes`) |
| ACCEPTED, MUA 2 hari lagi | `demo.client`, `demo.perorangan` | Ya. Menjadi PAYMENT_EXPIRED sekitar 10 menit (`payment_window_minutes`) |
| PAID besok pukul 16.00 WITA, dengan pendamping | `demo.client`, `demo.pekerja`, `demo.pendamping` | Tidak. Bertahan sampai pekerja berangkat |
| PAID 30 menit lagi, tombol Berangkat sudah aktif | `klien.01`, Dingin Jaya Teknik | Tidak |
| ON_THE_WAY, cuci mobil | `demo.client`, Kilap Mobil Bali | Tidak |
| ARRIVED, check-in pertama gagal lalu kedua lolos | `klien.02`, Potong Rambut Keliling Denpasar | Tidak |
| IN_PROGRESS, dokumentasi | `klien.03`, `demo.pekerja` | Tidak |
| AWAITING_VERIFICATION | `demo.client`, Teknik Panjer Mandiri | Status bertahan. Kodenya kedaluwarsa 60 menit setelah selesai, lalu client membuat kode baru |
| AWAITING_VERIFICATION terkunci setelah kode salah berulang | `klien.04`, Listrik Dewata | Status bertahan. Lockout lepas setelah 15 menit (`verification_lockout_minutes`) |
| COMPLETED, boleh diulas | `demo.client`, `demo.perorangan` | Ya. Menjadi SETTLED setelah 24 jam (`settlement_holding_hours`). Batas ulasan 14 hari tetap berlaku |
| DISPUTED OPEN | `demo.client`, Motor Sehat Denpasar | Tidak. Bertahan sampai admin memutus |
| DISPUTED UNDER_REVIEW | `klien.05`, Sejuk Bali Service | Tidak. Bertahan sampai admin memutus |
| Withdrawal REQUESTED | `demo.usaha` | Tidak. Bertahan sampai admin menyetujui atau menolak |

**Available Now butuh pekerja online.** Status online disimpan di memori server (D65). Saat server baru menyala, `available_now=true` mengembalikan nol listing. Ada dua cara menyalakannya:

- Pekerja login dan menyalakan toggle ketersediaan.
- Panggil `POST /dev/workers/presence` (hanya ada kalau `PAYMENT_GATEWAY=fake`, H92).

Cron `presence-sweep` mematikan toggle pekerja yang tidak online lebih dari 10 menit.

**Kapan seed dijalankan ulang.** Sebelum sesi demo frontend, supaya order hidup kembali segar. Lakukan hanya **selama UAT belum dimulai** (Bagian 5).

---

## 5. Reset dan pengamannya

`--reset`, dan setiap jalan normal, menghapus seluruh data simulasi:

- akun `@sim.jasana.test` beserta usaha, pekerja, listing, order, review, refund, sengketa, dan withdrawal-nya
- ledger dompet usaha simulasi (perluasan D130, usulan D205)
- berkas foto di folder Storage milik setiap pemilik usaha simulasi
- notifikasi admin non-simulasi yang merujuk order simulasi

Admin `@uat.jasana.test` tidak ikut dihapus.

**Reset menolak jalan** kalau ada data akun non-simulasi yang terkait data simulasi. Contohnya:

- order responden ke listing simulasi
- lamaran pekerja responden ke usaha simulasi
- tindakan `demo.admin` atas akun responden

Skrip lalu menampilkan jumlah per jenis relasi dan keluar dengan kode 1.

> **Jangan menjalankan reset atau seed ulang selama dan sesudah UAT.** Pengaman di atas hanya menghitung relasi yang terdaftar di skrip, jadi bukan jaminan mutlak. Data simulasi yang sudah dipakai responden harus dibiarkan sampai penelitian selesai. Setelah itu, akun UAT dihapus sesuai PRD 5.7.

---

## 6. Determinisme dan batasan

- **Isi data identik setiap kali dijalankan**, karena pilihan acak memakai PRNG berseed tetap. Itu mencakup nama, wilayah, harga, opsi, rating, jumlah per status, dan V2. Yang berbeda hanya UUID, nomor order, dan kode verifikasi, yang dibuat acak oleh service.
- **Waktu riwayat digeser setelah alurnya selesai.** Seluruh jejak waktu order terminal digeser mundur dengan selisih yang sama, termasuk ledger (usulan D205). Akibatnya, langkah-langkah di dalam satu order (berangkat, tiba, mulai, selesai) hanya berjarak beberapa detik. Pengecualiannya pencairan dana, yang dipasang sehari setelah selesai.
- **Notifikasi order riwayat dihapus.** Teks notifikasi memuat jam saat skrip dijalankan, jadi akan menyesatkan kalau dibiarkan. Notifikasi order hidup dibiarkan.
- **Notifikasi sengketa ikut sampai ke admin non-simulasi.** Sengketa hidup memberi tahu seluruh admin aktif, termasuk admin asli di Supabase dev dan admin UAT, lewat notifikasi in-app.
- **Usia akun ikut dimundurkan.** Akun dan listing simulasi bertanggal sekitar dua sampai lima bulan lalu, selalu sebelum order pertamanya, supaya laporan pengguna baru tidak menumpuk di hari skrip dijalankan.

---

## 7. Data massal untuk k6 (`--bulk`)

`--bulk <N>` menambah N penyedia perorangan beserta 1 sampai 3 listing ACTIVE masing-masing. Datanya di-insert langsung per 1.000 baris, tanpa order dan tanpa foto. Datanya tetap mematuhi aturan basis data:

- setiap penyedia punya pekerja pemilik yang ACTIVE dan bersedia ditugaskan (V6)
- setiap listing terpetakan ke pekerja itu (V7)
- seluruh opsi wajib punya harga

Akunnya `bulk-<n>@sim.jasana.test`, jadi ikut terhapus reset.

`--bulk` **hanya untuk basis data lokal** yang dipakai stress test k6 (usulan D207). Ke host lain, skrip berhenti dengan peringatan, kecuali ada `--bulk-remote`. Di `jasana_test`, `--bulk 2000` menambah sekitar 4.000 listing dalam waktu sekitar 35 detik, di atas jalan normal.

---

## 8. Foto listing

Bawaan skrip adalah PNG 640×480 buatan sendiri (usulan D206):

- gradien warna kategori, dengan pola geometris yang berbeda per sub-kategori dan variasi per listing
- tanpa teks, wajah, maupun foto apa pun
- dibuat lewat zlib bawaan Node, tanpa dependensi

Gambar diunggah ke folder `<user_id>/<uuid>` milik pemilik usaha, lalu dicatat lewat `addPhoto`, persis jalur produksi.

Kalau folder `scripts/sim-photos/<slug-sub-kategori>/` berisi gambar, gambar itu yang dipakai. Aturannya ada di `scripts/sim-photos/README.md`:

- PNG atau JPEG, diperiksa lewat magic bytes, maksimal 5 MB
- tanpa wajah orang
- hanya milik sendiri atau berlisensi bebas

Folder itu di-gitignore kecuali README-nya.

**Sejak 30 November 2026 (D304):** judul dan foto dibagikan per id listing lewat helper `assignDemoContent`, bukan diundi. Judul 130 listing kini unik. Foto asli berlisensi bebas dicatat di manifest `apps/api/scripts/sim/photo-credits.json` (sumber, fotografer, lisensi) dan dibagikan bergiliran per sub-kategori; manifest masih kosong sampai H184 dikerjakan.

### 8.1 Script demo

| Script | Fungsi |
|---|---|
| `npm run sim:online --workspace apps/api` | Menyalakan pekerja simulasi online (default 8) selama script berjalan, supaya mode Sekarang tidak kosong saat demo (D303). Tidak memakai jatah login. Ctrl+C mengembalikan toggle. `--sekali` untuk self-check |
| `npm run sim:refresh-demo --workspace apps/api` | Memperbarui judul dan foto listing simulasi di tempat (D304). Default dry-run, `--apply` untuk menulis, `--tanpa-foto` untuk judul saja. Idempoten |

Judul sudah diterapkan ke basis data dev pada 30 November 2026: 118 dari 130 judul berubah. Order lama tetap menyimpan judul lama di `snapshot_listing_title`.

---

## 9. Akun uji Postman dan sandbox

`npm run listings:deactivate-test` mencetak listing ACTIVE yang akan dinonaktifkan (dry-run). Dengan `-- --apply`, statusnya diubah menjadi INACTIVE. Targetnya:

- listing milik akun ber-domain `.test` selain `@sim` dan `@uat`, contohnya `@postman.jasana.test`
- listing di sub-kategori atau kategori nonaktif, termasuk dua temuan sandbox 9c

Akun ujinya dibiarkan, dan tidak ada baris yang dihapus (usulan D208).

> **Peringatan.** Menjalankan seed Postman ke Supabase dev memang sudah dilarang. Kalau tetap terjadi, seed itu membuat listing uji ACTIVE baru yang muncul di pencarian UAT. Jalankan `listings:deactivate-test -- --apply` lagi sesudahnya.

---

## 10. Langkah ke Supabase dev

Langkah ini dijalankan penyusun. Hentikan server dev lebih dulu.

1. `npm run listings:deactivate-test`. Periksa daftarnya, lalu jalankan `npm run listings:deactivate-test -- --apply`.
2. `npm run seed:simulasi -- --dry-run`. Catat host yang dicetak, dan pastikan tidak ada relasi data asing.
3. `npm run seed:simulasi -- --confirm-host <host>`.
4. `npm run db:verify`. V1, V5 sampai V8, V11, dan V12 harus nol baris.
5. Nyalakan server dev, lalu login dengan salah satu akun demo.

**Jangan pernah `--bulk` ke Supabase dev.**

---

## 11. Data dari uji frontend (kecualikan dari penelitian)

Uji frontend dengan server sungguhan menulis baris ke basis data dev yang sama dengan data simulasi. Baris berikut **bukan data pengguna atau skenario penelitian** dan harus dikecualikan saat mengolah data percakapan Asisten, akun, atau statistik lain untuk laporan.

| Sesi uji | Tanggal | Jenis | Id |
|---|---|---|---|
| W1a | 23 November 2026 | Akun daftar (email kemudian diganti di uji W1b) | `w1a.44764522@sim.jasana.test` |
| W8a | 26 November 2026 | Percakapan Asisten (tiga panggilan Gemini) | Belum dicatat, lihat laporan W8a |
| W8b | 26 November 2026 | Akun baru | user `09dd8538-7d2a-4194-8394-e347b9675bfa`, `w8b-klaim-1795708805351@sim.jasana.test` |
| W8b | 26 November 2026 | Sesi yang diklaim | chat_sessions `c472f9d4-609c-4128-a3a4-cf23db41d9dd`, chat_messages 47 sampai 50 |
| W8b | 26 November 2026 | Sesi tamu yatim dari percobaan gagal | chat_sessions `dd88ce21-0f73-4504-8afd-01650af59135`, chat_messages 45 dan 46 |
| Uji manual | 26 November 2026, 23.50 WITA | Percakapan Asisten dicoba langsung di browser oleh Candra | chat_sessions `a763fb36-afe4-47a0-bafd-cd4934a12767`, chat_messages 43 dan 44, user `b955133a…` |
| W3a | 29 November 2026 | Pesanan uji dari `demo.client` ke Listrik Dewata, status awal PENDING_ACCEPTANCE, jadwal 2 Desember 2026 10.00 WITA | orders `2e3ec9ce-8610-48e3-94de-6f02f5af5264` (ORD-20261129-E6F2700A, alamat tersimpan) dan `bd44fa5a-df46-4bfa-ac0f-ef43411aa1a4` (ORD-20261129-DD815156, lokasi GPS) |
| W3b | 29 November 2026 | Pembatalan oleh client lewat dialog | ORD-20261129-E6F2700A kini CANCELLED ("Oleh kamu"). ORD-20261129-DD815156 tetap PENDING_ACCEPTANCE, disimpan untuk W3c |
| W3c | 29 November 2026 | Order A diterima pemilik Listrik Dewata dengan pekerja `pekerja.listrik-dewata.3`, dibayar lewat gateway palsu, dan diberi pesan uji. Kini PAID, disimpan untuk uji alur berangkat di W5 (mulai 2 Desember 2026 09.00 WITA) | ORD-20261129-DD815156: payment `a8a481e4-1440-430a-9e7e-9650aeee8bdd` (FAKE), ledger ESCROW_HOLD 218 (+126.000), order_status_histories 1019 dan 1020, order_messages 10 sampai 14. 13 notifikasi in-app, 7 email ORDER_STATUS |
| W3c | 29 November 2026 | Order B mode Sekarang dari `demo.client` ke "Cuci AC Split Panggilan" (Listrik Dewata), dibayar lewat gateway palsu, dijalankan pekerja sampai selesai. Percobaan kode 1 sampai 5 salah, percobaan 6 ditolak 429 selama terkunci, lalu kode benar. Kini COMPLETED dan akan SETTLED lewat cron setelah 30 November 2026 18.48 WITA, sehingga 126.000 masuk ke saldo tersedia Listrik Dewata, laporan admin, dan penghitung pesanan selesai (D150) | ORD-20261129-8A817AE5 (`d436a5c0-ac2c-4f30-a352-75e9f9278f09`): payment `8ffa3baa-d5ef-4f4f-8351-453e64e8250d`, ledger ESCROW_HOLD 219 (dan ESCROW_RELEASE saat settled), order_status_histories 1021 sampai 1028, order_offers `9cd924ee…`. 13 notifikasi in-app, 14 email ORDER_STATUS |
| W3d | 29 November 2026 | Komplain dari `demo.client` atas order B, kategori Hasil kurang baik, tiga bukti (JPEG, PDF, PNG lewat Tambah bukti). Order B kini DISPUTED, tidak akan SETTLED, dan komplain dibiarkan OPEN untuk uji admin W7. Berkas `.exe` berganti nama ditolak 422 tanpa baris bukti | ORD-20261129-8A817AE5: dispute `7c414acc-da5c-4628-83a0-2107576a9474`, order_status_histories 1029, bukti `1c5e03cb-0a38-408e-850d-4bd80c08ca30` (`dispute-evidences/7c414acc-da5c-4628-83a0-2107576a9474/1d01aa94-743a-4bd3-a98b-4d43ce20aaf7.jpg`), `e23d24e7-fddb-47cf-bd73-e37521ab3085` (`.../e9cb237a-8339-42e4-937e-898065abeb63.pdf`), `d81ed7bb-1de2-4210-b0e3-695f5f6dfb59` (`.../d46ba3c2-5769-42bd-a513-584e327ab580.png`), notifications 3412 sampai 3429 |
| W3d | 29 November 2026 | Order C, uji Xendit sandbox ujung ke ujung: Terjadwal 30 November 2026 00.45 WITA, dipesan `demo.client` lewat UI ke Listrik Dewata (Cuci AC Split Panggilan), diterima pemilik lewat API, dibayar GOPAY di invoice sandbox, dikerjakan `pekerja.listrik-dewata.3` lewat API, COMPLETED, diulas rating 5 dan dibalas pemilik. Akan SETTLED lewat cron setelah 30 November 2026 23.45 WITA dan masuk ke saldo Listrik Dewata serta laporan admin | ORD-20261129-8B725642 (`52da9789-dbf1-44de-9644-4ff8a64d7e57`): payment `e8ed2b1f-a8e7-4735-9522-008e8d983b82` (external id `PAY-bf27644a-f976-4c3a-85c0-2bbe6d342fd5`, invoice Xendit `6b0c4594550d3e1a359cfe92`), webhook_events `9af49ba4-8a39-41b7-8ce2-7bbcd8df8814`, ledger ESCROW_HOLD 220 (+126.000), order_status_histories 1030 sampai 1037, review `95b14b48-ba72-4830-b4fc-3cdfbc747981`, notifications 3430 sampai 3458 |
| W5a | 30 November 2026 | Lima order uji dari `demo.client` ke Listrik Dewata (Cuci AC Split Panggilan) untuk aksi pemilik. T-1 diterima dengan penanggung jawab Lestari Kusuma dan pendamping I Gede Rahmawati, ganti penanggung jawab ditolak WORKER_HAS_INFLIGHT_ORDER, pendamping dikosongkan, lalu dibatalkan (CANCELLED). T-2 ditolak (REJECTED). T-3 diterima lalu dibiarkan (PAYMENT_EXPIRED). S-1 mode Sekarang diterima pemilik dari daftar penerima lalu dibiarkan (PAYMENT_EXPIRED). S-2 mode Sekarang dibiarkan (EXPIRED) | T-1 `e078a457-8164-4e72-8c37-8649df9c51b7` (ORD-20261130-BA541A9A), T-2 `b018268d-4f23-40a4-83e3-cdc81ec02814` (ORD-20261130-31E875C3), T-3 `7a6bec3a-3744-4d48-b819-055e599029f7` (ORD-20261130-AAA06A6D), S-1 ORD-20261130-96101B34 (uuid belum dicatat), S-2 `8b5a7289-71b3-4d63-a3c6-f8353f6f8337` (ORD-20261130-458E9C3D) |
| W5a | 30 November 2026 | `sim:online` dijalankan dengan 58 pekerja simulasi lalu dihentikan paksa. Toggle 50 pekerja dikembalikan lewat API dari snapshot (selisih 0), tetapi lokasi terakhir yang diisi script tidak dikembalikan (H190) | `workers.last_latitude`, `last_longitude`, `location_updated_at` pekerja simulasi berubah |
| W5b | 30 November 2026 | Dua order uji Sekarang dari `demo.client` ke Seminyak Car Wash ("Salon Mobil Panggilan Lengkap") untuk kriteria perebutan tawaran, dengan pekerja `pekerja.seminyak-wash.4` dan `.2`. N-2: kedua pekerja menekan Lewati (EXPIRED). N-1: kedua pekerja menekan Ambil bersamaan, satu menang, lalu tidak dibayar (PAYMENT_EXPIRED). Toggle kedua pekerja dimatikan lagi, dan `location_updated_at` dikembalikan lewat `sim:online --pulihkan` (selisih nol) | N-2 ORD-20261130-356AB56D (`ef55cdff…`), N-1 ORD-20261130-BED9ABFE (`fcdad1ba…`) |
| W5c | 30 November 2026 | O1, pesanan Terjadwal dari `demo.client` ke Seminyak Car Wash ("Salon Mobil Panggilan Lengkap"), penanggung jawab `pekerja.seminyak-wash.2`, dibayar lewat gateway palsu, dijalankan lewat Playwright dengan GPS tiruan sampai COMPLETED, lalu pemilik mengirim pesan dan membuka komplain dengan satu bukti PNG. Kini DISPUTED dengan komplain dari sisi pemilik, disimpan untuk uji admin W7 | ORD-20261130-AD90FD67 (`084dcec8-0b9c-4dab-bd32-53cd6a739c27`) |
| W5c | 30 November 2026 | O2, pesanan Terjadwal yang sama dengan penanggung jawab `pekerja.seminyak-wash.4`, diuji di iPhone penyusun lewat tunnel HTTPS sampai COMPLETED. **Koordinat di keempat baris `order_checkins` O2 sudah diganti dengan koordinat alamat "Rumah" untuk menghapus posisi asli HP, jadi jangan dibaca sebagai data check-in asli.** `distance_meters` dan `accuracy_meters` di baris itu tetap asli. Titik layanan pesanan dan lokasi pekerja sudah kembali ke nilai awal | ORD-20261130-26E57425 (`a4ee859c-ad9b-4f0e-919a-33b5cdaae80b`) |
| W6 | 30 November dan 1 Desember 2026 | Order C (ORD-20261129-8B725642) SETTLED lewat cron 30 November 2026 23.50 WITA (ledger 223). Dua pengajuan pencairan uji dari Listrik Dewata lewat UI, keduanya dibiarkan REQUESTED untuk uji admin W7: Rp100.000 ke BCA 1234567890 a.n. "Uji Jasana W6" (jalur berhasil sandbox) dan Rp50.000 ke BCA 999999 a.n. "Uji Jasana W6 Gagal" (pemicu gagal sandbox Xendit, D137). Saldo tersedia Listrik Dewata 378.000 menjadi 228.000, saldo tertahan tetap 504.000. Nomor rekening adalah nilai uji, bukan rekening sungguhan | wallet `40cbf58f-0419-4d20-81d4-e6cbb2137248`, withdrawals `9bce64dd-cc72-4280-90dc-3dcbf19dc0af` (ledger 224) dan `b97e6fdb-f1bc-435d-b4b6-a447606167a3` (ledger 225) |
| W7a | 1 Desember 2026 | Komplain order B diputus admin `demo.admin` "Kembalikan sebagian" Rp40.000 (gateway fake): order SETTLED, dispute RESOLVED_PARTIAL, komisi dikembalikan Rp4.000, refund PARTIAL tetap PROCESSING dengan referensi `fake-ref-` (H203). Saldo Listrik Dewata 228.000 / 504.000 menjadi 318.000 / 378.000 (tersedia / tertahan) | ORD-20261129-8A817AE5: refund `5749e86d-5dd2-4510-a46e-8282ac50af92`, ledger 226 (REFUND_DEDUCTION) dan 227 (ESCROW_RELEASE) |
| W7a | 1 Desember 2026 | Komplain O1 diputus "Lepas dana ke penyedia": order SETTLED, dispute RESOLVED_RELEASE. Saldo Seminyak Car Wash 0 / 90.000 menjadi 45.000 / 45.000 | ORD-20261130-AD90FD67 (dispute `9c194a5d-930b-438f-893f-4026de233c96`), ledger 228 (ESCROW_RELEASE) |
| W7a | 1 Desember 2026 | Dua pencairan W6 disetujui admin lewat Xendit sandbox, tetapi tertahan DISBURSING karena Xendit masih ACCEPTED (H207). Jangan tekan "Periksa status" saat gateway fake. Pencairan lama `ed913010…` (DISBURSING, bukan data W7a, kemungkinan sisa uji sandbox Fase 8) ikut tertahan | `9bce64dd…` (payout `disb-762b8325-a864-444f-857f-49c80d2d2d32`), `b97e6fdb…` (payout `disb-455d3761-cec2-4f28-8e0c-2c34b4b52953`) |
| W7b | 1 dan 2 Desember 2026 | Entri uji katalog oleh `demo.admin`, semuanya tidak publik dan tidak bisa dihapus permanen (H211): kategori "Uji W7b", sub-kategori "Uji W7b Layanan", isian "Luas area" dan "Paket uji W7b". Parameter `order_message_rate_per_minute` diubah 20 ke 21 ke 20, sehingga kini ada baris bernilai 20 dengan `updated_by` `demo.admin` (sebelumnya memakai bawaan). Ulasan order C disembunyikan lalu ditampilkan kembali, rating listing dan penyedia kembali seperti semula | kategori `5d3d0068-bd49-4365-9416-acc6b039545d`, sub-kategori `c1dc5407-d24a-4166-a544-e213cd22341e`, isian `bb7696cf-849b-4bd1-a2d0-0e0cd4430d78` dan `7ce90a83-dd7a-4045-9f92-e42ea07ff283`, review `95b14b48-ba72-4830-b4fc-3cdfbc747981` |
| W4a | 6 Desember 2026 | Akun uji penyedia didaftarkan lewat UI (kata sandi `Simulasi-Jasana-2026`, ponsel jelas palsu), mendaftar perorangan dengan dokumen sintetis bertuliskan "DOKUMEN UJI JASANA", ditolak admin, diperbaiki, disetujui, lalu naik tipe menjadi usaha dengan pekerja dan disetujui. Kini VERIFIED tipe BUSINESS, belum punya jasa. Dua pendaftaran sisa Postman ditolak (H204) | `uji-penyedia-w4a@sim.jasana.test`: user `5478cfab-56a5-4523-98ca-c8fd27bdb76c`, provider "Uji Penyedia W4a Servis" `8b0ef31a-b944-4da9-adca-7bd522c90492`, wallet `0f5ea337-74ad-4138-8e8a-a7336badba19`, pekerja pemilik `ca926fa0-38e1-4e20-8416-5ced4cd954d6`. Dokumen putaran 1 (ditolak): KTP `f063e95d-5223-433b-bfa4-9622400241e1`, swafoto `1c4ce70b-0b6d-441a-bc7f-a946aca3f349`; putaran 2: KTP `1ccff260-5d60-4c91-9a84-c99fa442fae1`, swafoto `e2702eef-124d-4b3f-8729-b166a325a421`; NPWP naik tipe `a2dff4e4-ec2e-4979-84b5-1d8b9c34b458`; berkas di `kyc-documents/8b0ef31a-b944-4da9-adca-7bd522c90492/`. Pendaftaran Postman yang ditolak: `7ba97a87-db2e-42f1-a864-e0bf566efd4c`, `2a1d9845-150a-490b-b81c-8ee3d76a57f7` |
| W4b | 6 Desember 2026 | Jasa uji "Uji W4b Tukang Listrik" dibuat dari akun `uji-penyedia-w4a`, diberi Spesifikasi, harga Pilihan (Pasang MCB Rp50.000, jumlah titik Rp25.000 per titik), pemetaan pekerja pemilik, dua foto sintetis bertuliskan "FOTO UJI JASANA" (foto 2 dijadikan utama), dan dua FAQ, lalu ditayangkan, dicek sebagai tamu di `/cari` dan `/listing/[id]`, dan dinonaktifkan. Kini INACTIVE | listing `769e89e0-78f6-4fa2-96cf-24c746d1df96` (provider `8b0ef31a-b944-4da9-adca-7bd522c90492`), pemetaan pekerja `233d62da-a453-4…`, harga pilihan `5617e2b4-8bde-4c4e-9300-e1937bfdcff9` dan `a4877ce7-e04c-4c17-b96a-5ebbd92f572b`, foto `8b410767-3455-4e0a-b177-f7b9a16853cd` dan `973f8690-c3d8-40a1-8ec0-01e9abb25a95` (di `listing-photos/5478cfab-56a5-4523-98ca-c8fd27bdb76c/`), FAQ `c156d2db-be2a-43a9-ae01-a0635c91ed89` dan `c6e5f631-d3d5-4f9a-9672-c451afefdc82` |
| W4c | 6 Desember 2026 | Akun pelamar uji didaftarkan lewat UI (kata sandi `Simulasi-Jasana-2026`, ponsel jelas palsu) dan melamar ke "Uji Penyedia W4a Servis": lamaran pertama ditolak, lamaran kedua disetujui dengan jasa W4b, izin penugasan dimatikan, pemetaan jasa diatur ulang, lalu dikeluarkan (RESIGNED). Jasa "Uji W4b Tukang Listrik" tayang 14.31.53 sampai 14.38.26 WITA lalu kembali INACTIVE | `uji-pekerja-w4c@sim.jasana.test`: user `b8d7c837-3101-46b5-87aa-ffb14676b62a`, provider_workers `d718b9db-7dcd-409d-8589-6d99fb594f9e` (REJECTED) dan `b1e0132f-53ac-4b84-a740-0ab302f7aae1` (RESIGNED), worker_listings `4bf93b28…` dan `4a0afa66…` (tidak berlaku karena keanggotaan berakhir) |
| W4c | 6 Desember 2026 | Tiga usulan taksonomi dari "Uji Penyedia W4a Servis" di bawah kategori uji W7b, yang diaktifkan 15.05.41 sampai 15.06.15 WITA (sub-kategori 15.05.47 sampai 15.06.10). Usulan jenis jasa "Uji W4c Jenis Jasa" disetujui menjadi sub-kategori nonaktif, usulan pilihan "Paket 4 jam" disetujui dengan durasi 240 menit, usulan isian "Uji W4c Isian" ditolak dengan catatan. Seluruh isi kategori uji kembali nonaktif | usulan `959a69c2-7de4-4086-b689-60eaf4eb8b58` (hasil sub-kategori `ca648d06-2599-496b-8e07-02efd231a63a`), `bd7c5d57-e423-401e-a318-251b794dfbe6` (isian `7ce90a83-dd7a-4045-9f92-e42ea07ff283`), `86c02b60-6e2e-442d-8f34-8d8d1709765f` (REJECTED) |
| W9a | 6 Desember 2026 | Uji pusat notifikasi dengan akun uji: satu notifikasi ditandai dibaca dan sisanya lewat "Tandai semua dibaca" (7 baris di akun penyedia uji, 1 baris di akun pelamar uji) | `uji-penyedia-w4a` (user `5478cfab…`) notifikasi 3655; `uji-pekerja-w4c` (user `b8d7c837…`) notifikasi 3649 |
| W9a | 6 Desember 2026 | Refund pesanan B dari W7a (gateway fake, Rp40.000) diselesaikan lewat "Periksa status" di `/admin/pengembalian-dana` oleh demo.admin: PROCESSING menjadi COMPLETED pukul 19.53.11 WITA, `completed_by` null, pesanan tetap SETTLED, tanpa baris ledger baru. Notifikasi pelanggan tercatat dengan `recipient_role` CLIENT; baris email gagal di SMTP | refund `5749e86d-5dd2-4510-a46e-8282ac50af92` (ORD-20261129-8A817AE5), notifikasi 3657 (IN_APP), 3658 (EMAIL, FAILED) |

Akun `demo.client` dan `klien.40` juga dipakai uji W1b, W1c, dan W8 (profil, kata sandi, alamat), tetapi seluruh perubahannya sudah dikembalikan ke keadaan semula.
