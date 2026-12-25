# Arah Desain v3 (Fase A)

Status: **usulan, belum disetujui.** Tidak ada kode, `docs/`, atau register yang diubah. Tanggal: 26 Desember 2026, branch `design/v3`.

**Dikunci dan tidak diusulkan berubah:** seluruh token warna dan aturan pemakaiannya (Design System Bagian 1 dan 6.4), label status dan glosarium (Bagian 7 dan 9), aksesibilitas (Bagian 11), serta perilaku dan alur.

**Screenshot "sebelum":** `design-v3/screenshot/sekarang/`, 9 halaman x 2 lebar (390 dan 1280 px). Folder ini **tidak boleh ditimpa** di fase berikutnya karena dipakai sebagai pembanding di laporan TA. Hasil redesign disimpan di folder lain, misalnya `design-v3/screenshot/sesudah/`, dengan nama berkas yang sama.

---

## 1. Masalah tampilan sekarang

**Kesimpulan:** logika produknya sudah khas Jasana (badge Sekarang, hijau hanya untuk yang aktif, dana ditahan, kode verifikasi), tetapi bentuknya masih generik. Hampir semua isi memakai kotak putih bergaris yang sama, dengan ukuran huruf yang berdekatan. Tampilan yang lebih bersih datang dari mengurangi kotak dan mempertegas skala, bukan dari menambah hiasan.

| Penilaian | Publik | Pelanggan | Usaha | Pekerja | Admin |
|---|---|---|---|---|---|
| Critique (10 heuristik Nielsen, maks. 40) | 28 | 27 | 27 | 28 | 27 |

Audit teknis untuk semua halaman: **15 dari 20** (aksesibilitas, performa, tema, responsif, dan integritas masing-masing 3 dari 4). Nilai performa bersifat sementara, karena waktu muat tidak diukur.

### 1.1 Masalah visual, dari yang paling berdampak

| # | Masalah | Halaman | Bukti | Sumber |
|---|---|---|---|---|
| V1 | **Sisa waktu tawaran tenggelam.** Satu-satunya fakta yang kedaluwarsa tampil 14 px, sama dengan alamat dan durasi, di bawah judul 18 px | Dasbor usaha, beranda pekerja | `dasbor-usaha-*`, `beranda-pekerja-*` | `countdown.tsx:43`, `offer-card.tsx:101` |
| V2 | **Semua isi dibingkai.** Penyedia, tabel pilihan, ulasan, fakta, saldo, dan pesanan memakai kotak yang sama, sehingga bingkai tidak menandai apa pun | Semua, paling terasa di beranda dan detail jasa | `detail-jasa-1280` | 59 panel ditulis tangan di 39 berkas |
| V3 | **Hierarki huruf datar.** 22, 18, 16, dan 14 px, sebagian besar tebal 600. Di editor, "Info jasa", "Jenis jasa", dan "Servis AC" terbaca hampir setara | Semua | `editor-jasa-1280` | `globals.css:261` |
| V4 | **Bar bayar di HP kurang tegas.** "Batalkan pesa…" terpotong dan selebar "Bayar sekarang". Total harga ada jauh di bawah | Detail pesanan 390 | `detail-pesanan-390` | `order-action-bar.tsx:133` |
| V5 | **Hero beranda saling berebut.** Panel hijau Asisten (sekitar 250 px) lebih besar daripada kartu pencarian (sekitar 165 px). Di HP, jasa pertama baru muncul sekitar 1.540 px dari atas | Beranda | `beranda-*` | `(publik)/page.tsx`, `assistant-card.tsx` |
| V6 | **Harga pilihan seperti buku besar.** Empat tabel berbaris 48 px, termasuk satu tabel khusus untuk satu baris "Per unit". Ulasan terdorong jauh ke bawah | Detail jasa | `detail-jasa-*` | `listing/[id]/page.tsx:116` |
| V7 | **Bar menempel memakan layar HP.** 259 px dari 844 px (31%) di detail pesanan, 200 px di detail jasa, 198 px di formulir pesan | Tiga halaman itu, 390 | Diukur | `site-header.tsx:12`, `header-search.tsx` |
| V8 | **Langkah aktif tidak terlihat.** Langkah selesai dan langkah aktif digambar sama persis: lingkaran hitam | Editor jasa | `editor-jasa-*` | `stepper.tsx:54` |
| V9 | **Pilihan terpilih menempel.** Dua pilihan aktif yang berdampingan membentuk garis hijau ganda | Formulir pesan, editor jasa | `editor-jasa-1280` | `choice-list.tsx:25` |
| V10 | **Tombol sekunder terlalu kuat.** "Lihat profil publik" dan "Buka saldo" bergaris gelap seperti kolom isian | Dasbor usaha, header | `dasbor-usaha-1280` | `button.tsx` (`outline`) |
| V11 | **Header selalu berbayang**, padahal Design System Bagian 4 memintanya hanya saat halaman digulir | Semua | Semua gambar | `site-header.tsx:12`, `sidebar-shell.tsx:35` |

### 1.2 Temuan audit

| # | Tingkat | Temuan | Sumber |
|---|---|---|---|
| A1 | P1 | Panel tab bisa difokus keyboard tetapi tidak punya cincin fokus (WCAG 2.4.7) | `tabs.tsx`, `TabsContent` |
| A2 | P1 | `/cari` bergeser ke samping di lebar 320 px (isi 364 px), termasuk pada zoom 400% (WCAG 1.4.10) | `search-page.tsx:193` dan `:241` |
| A3 | P1 | Ilustrasi hero berulang terus tanpa tombol jeda (WCAG 2.2.2). Ini pengecualian sadar D410, jadi perlu keputusanmu | `hero-illustration.css` |
| A4 | P2 | Switch ketersediaan pekerja hanya bisa ditekan di area 44 x 24 px. Pembungkus 44 px-nya `div` biasa, jadi ketukan di tepinya tidak berpengaruh | `availability-toggle.tsx:131` |
| A5 | P2 | Tombol tab 38 px di dalam wadah 44 px | `tabs.tsx` |
| A6 | P2 | Tautan berdiri sendiri 18 sampai 20 px: "Lihat semua" di beranda, footer, "Lihat halaman jasa" | `category-sections.tsx:49`, `site-footer.tsx`, `order-detail.tsx:171` |
| A7 | P2 | Lonceng dan dua tautan di area pekerja 44 px, seharusnya 48 px | `notification-bell.tsx:46`, `offer-card.tsx:151`, `worker-home.tsx:165` |
| A8 | P3 | Urutan judul `/cari` di HP melompat dari h1 ke h3. Perbaikannya butuh judul tersembunyi baru, jadi teksnya perlu persetujuanmu | `search-page.tsx` |

**Yang sudah baik dan dipertahankan:** disiplin warna aksi dan live, rincian harga yang jelas, status selalu berikon dan berteks, serta cincin fokus yang seragam pada kontrol. Pemeriksa token bersih dan axe tidak menemukan pelanggaran kontras.

**Terkunci, hanya dicatat:** hitung mundur di bawah 5 menit selalu merah, banner menunggu pembayaran memakai kuning, dan kartu tawaran pemilik tidak menampilkan harga.

---

## 2. Arah desain: "Tenang, dengan satu fakta besar"

1. **Bidang, bukan kotak.** Bingkai hanya untuk objek yang bisa dibuka dan panel aksi. Isi lain dipisah jarak atau garis tipis.
2. **Satu fakta terbesar per layar.** Sisa waktu di tawaran, harga di detail jasa, total di pembayaran, saldo di dasbor.
3. **Lebih sedikit ukuran, loncatan lebih jelas.** Judul lebih tegas, metadata lebih ringan.
4. **Layar tugas menyingkirkan yang bukan tugas.** Saat memesan dan membayar, bar dan aksi sampingan mengecil.
5. **Bayangan punya satu arti:** panel aksi utama di halaman, atau elemen yang melayang.

**Dari UI UX Pro Max.** Yang dipakai: arah Flat dan Minimalism/Swiss untuk layanan rumah, kepadatan standar, gerak halus, dan Plus Jakarta Sans sebagai huruf tunggal untuk judul dan isi. Yang dibuang: palet biru dan oranye (melanggar palet terkunci), Poppins dan Open Sans, serta animasi gulir GSAP (dependency baru). Arah Flat menyarankan tanpa bayangan sama sekali; usulan ini menyimpan satu bayangan lembut untuk panel aksi, karena `--background` dan `--card` hampir sama terang.

---

## 3. Usulan token non-warna

### 3.1 Tipografi (Plus Jakarta Sans tetap)

| Token | Sekarang | Usulan | Alasan |
|---|---|---|---|
| `display` (HP) | 30/36, 700 | **32/38, 700**, jarak huruf -0,02em | Lebih tegas |
| `display-lg` | 40/48, 700 | **44/50, 700**, -0,025em | Menurut perhitungan, 48 px membuat judul hero pecah menjadi empat baris |
| `h1` | 28/36, 700 | HP **28/34**, mulai `md` **32/40**, 700, -0,02em | Jarak ke h2 lebih jelas |
| `h2` | 22/30, 600 | **20/28, 700**, -0,01em | Lebih kecil tetapi lebih tegas |
| `h3` | 18/26, 600 | **16/24, 600** | Judul kartu dibedakan lewat tebal |
| `angka` (baru) | Tidak ada | **28/32, 700, tabular** | Fakta terbesar: hitung mundur, harga, total, saldo |
| `body`, `body-sm`, `caption` | 16/24, 14/20, 12/16 | **Tetap** | Isian tetap 16 px karena Safari iOS |
| Tebal metadata | Campuran 400, 500, 600 | **400**, dan 600 hanya untuk nilai penting | Mengurangi tebal yang merata |
| Angka uang | Selalu `tabular-nums` | Tabular di tabel, rincian harga, dan `angka`; proporsional di teks dan kartu | Angka 1 versi tabular berkaki sehingga tampak seperti huruf lain |

### 3.2 Jarak dan kepadatan

| Aspek | Sekarang | Usulan |
|---|---|---|
| Antarbagian, publik | 40 px, `md` 48 sampai 56 px | **48 px, `md` 72 px** |
| Antarbagian, usaha, pekerja, admin | 32 px | **32 px, `lg` 40 px** |
| Judul bagian ke isi | 12 sampai 16 px | **16 px** |
| Padding panel | 16 sampai 20 px, tidak seragam | **16 px di HP, 24 px mulai `md`**; kartu dalam daftar 16 px |
| Baris baca saja (harga pilihan) | 48 px | **40 px, teks 14 px** |
| Baris yang bisa ditekan | 56 px | **Tetap** |
| Tombol | 36, 44, 48 px | **Tetap** (D252) |

### 3.3 Radius

| Token | Sekarang | Usulan | Pemakaian |
|---|---|---|---|
| `radius-sm` | 6 px | **6 px** | Checkbox, tag |
| `radius-md` | 10 px | **12 px** | Tombol, isian, opsi, menu aktif |
| `radius-lg` | 14 px | **16 px** | Kartu, panel, foto |
| `radius-xl` | 20 px | **24 px** | Dialog, sheet |
| `radius-full` | Badge, avatar, switch | **Tetap** | Aturan pill D249 tetap berlaku |

### 3.4 Garis dan bayangan

Warna bayangan memakai warm black transparan yang sudah dipakai `card-lift`. Tidak ada warna baru.

| Aspek | Sekarang | Usulan |
|---|---|---|
| Kartu yang bisa dibuka | Garis `--border`, terangkat saat hover | **Tetap** |
| Panel aksi utama | Garis `--border`, tanpa bayangan | **`shadow-panel`**: `0 1px 2px / 0,04` dan `0 8px 24px -12px / 0,10`, garis transparan supaya tetap terlihat di mode kontras tinggi. Satu per layar |
| Isi baca saja | Kotak bergaris | **Tanpa kotak**, dipisah jarak atau garis `--border` |
| Header | Garis dan `shadow-sm` permanen | **Garis saja**, bayangan hanya saat digulir |
| Popover, dialog, toast | `shadow-md` dan `shadow-lg` campur | **`shadow-lg` seragam** |

### 3.5 Ikon, ilustrasi, dan gerak

| Aspek | Sekarang | Usulan |
|---|---|---|
| Ikon di tombol | Setiap aksi berikon (D402) | **Tetap**, kecuali aksi kedua di bar HP yang sempit |
| Ikon fakta dan kategori | Di dalam kotak berlatar | **Tanpa kotak**, 24 px, sejajar teks |
| Ilustrasi hero | Berulang 10 detik terus-menerus | Bentuk tetap, tombol "Pesan" di dalamnya jadi teks biasa. Pengulangan: lihat pertanyaan 4 |
| Durasi gerak | 150 dan 200 ms | **Tetap**, tanpa library baru |

---

## 4. Gaya komponen dasar

| Komponen | Sebelum | Sesudah |
|---|---|---|
| **Tombol** | Radius 10. Aksi sampingan memakai `outline` bergaris gelap | Radius 12. Tujuan sampingan ("Buka saldo", "Lihat profil publik") memakai `secondary` yang sudah ada. `outline` untuk pasangan aksi utama (Tolak, Batalkan) |
| **Panel** | 59 kotak ditulis tangan | Satu komponen `Panel` dengan tiga varian: `kartu` (bisa dibuka), `aksi` (bayangan), `polos` (tanpa bingkai) |
| **Isian** | Garis `--input`, radius 10 | Radius 12. Garis dan fokus tetap, demi kontras 3:1 |
| **Pilihan** | Baris menyatu, garis hijau bertumpuk | Petak terpisah berjarak 8 px, radius 12. Latar pucat dan garis hijau 2 px tetap |
| **Tab** | Tombol 38 px, panel tanpa cincin fokus | Tombol 44 px dan cincin fokus standar. Gaya netral D401 tetap |
| **Badge** | Pill 28 px | Bentuk tetap. Badge mode tidak diulang di tempat yang judulnya sudah menyebutnya |
| **Tabel** | Baris 65 px, tombol "Periksa" bergaris di tiap baris | Tombol baris memakai `ghost`, nominal tebal 600, dan bayangan tepi saat tabel masih bisa digeser. Badge status tetap |
| **Dialog** | Radius 20 | Radius 24, padding 24 px, `shadow-lg`. Ukuran dan perilaku tetap |
| **Stepper** | Selesai dan aktif sama-sama hitam penuh | Aktif: hitam penuh dengan cincin luar. Selesai: latar putih, garis dan angka hitam. Berikutnya: tetap |
| **Hitung mundur** | 14 px di semua tempat | Varian besar memakai `angka` di kartu tawaran dan banner bayar; ukuran kecil tetap ada |
| **Bar aksi HP** | Dua tombol sama lebar, label terpotong | Aksi utama mengisi sisa ruang, aksi kedua selebar labelnya. Tinggi bar tetap |
| **Header** | Berbayang, baris cari selalu tampil di HP | Garis saja. Baris cari di halaman tugas: lihat pertanyaan 3 |
| **Sidebar dan navigasi bawah** | Menu aktif hijau pucat | Warna tetap. Radius 12, dan 11 menu admin dikelompokkan lewat jarak tanpa judul baru |

**Cara penerapan.** Token radius dan huruf langsung berpengaruh ke seluruh aplikasi, jadi fase pertama akan ikut mengubah halaman di luar percontohan. Panel dipindah ke komponen bersama bertahap per halaman. Token baru wajib ditulis di `globals.css` karena pemeriksa token menolak nilai arbitrer.

---

## 5. Tiga halaman percontohan Fase B

| Halaman | Yang diuji | Kenapa |
|---|---|---|
| **Beranda** (`/`) | V2, V3, V5, V10, A3, A6 | Kesan pertama, dan penguji terberat untuk skala huruf dan jarak |
| **Detail jasa** (`/listing/[id]`) | V2, V3, V6, angka besar, panel aksi | Tempat pelanggan memutuskan, dan pembeda paling jelas di HP dan desktop |
| **Dasbor usaha** (`/usaha`) | V1, V2, V10, sidebar, header | Halaman padat dengan batas waktu. Kartu tawarannya juga dipakai beranda pekerja |

Komponen bersama dibangun lebih dulu, sebelum halaman pertama. Ketiganya belum menguji stepper, pilihan, dan bar bayar (V4, V8, V9). **Formulir pesan** adalah calon keempat kalau kamu ingin alur pesan ikut dinilai.

---

## 6. Keputusan lama yang tersentuh

Semuanya **usulan D baru**. Nomor terakhir di register adalah D445, dan pencatatannya tetap olehmu.

| Keputusan | Yang berubah |
|---|---|
| D242 | Hitung mundur besar di kartu tawaran. Kartu tetap tanpa bayangan |
| D247 | Skala tipografi dan token `angka` |
| D249 | Angka radius 10 menjadi 12 px. Aturan pill tetap |
| D256, D282 | Bobot tombol di bar bawah. Urutan kartu harga di HP kalau pertanyaan 5 disetujui |
| D402 | Aksi kedua di bar HP boleh tanpa ikon |
| D410 | Tombol tiruan dan pengulangan ilustrasi |
| D411 | Posisi dan ukuran kartu Asisten |
| D433 | Tampilan langkah selesai |
| Design System 4, 6.2 | `shadow-panel`, dan `MoneyText` yang tidak selalu tabular |

---

## 7. Risiko

### 7.1 Uji e2e

Sebagian besar uji mencari elemen lewat peran dan teks, dan keduanya tidak berubah. Yang rawan adalah uji yang mengukur posisi:

| Berkas | Yang diukur | Pemicu |
|---|---|---|
| `beranda.e2e.ts` | Judul sampai petunjuk mode muat di 390 x 844; tautan Asisten; ilustrasi | Huruf lebih besar, kartu Asisten pindah |
| `asisten-widget.e2e.ts` | Jarak tombol Asisten tepat 16 px dari tepi dan navigasi bawah, posisi toast | Tinggi bar atau navigasi berubah |
| `akun-r4.e2e.ts` | Toast di bawah header dan di atas 120 px; header tamu di 320, 390, 1280 px | Tinggi atau susunan header |
| `pekerja-desktop.e2e.ts` | Menu dan tombol minimal 48 px, aksi di kanan Rincian | Sidebar, kolom detail tugas |
| `perapian.e2e.ts` | Posisi toast terhadap dialog | Ukuran dialog |
| `usulan.e2e.ts` | Dialog di tengah | Ukuran dialog |
| `editor-jasa.e2e.ts` | Nama tombol stepper | Hanya kalau struktur stepper berubah |

- Tinggi bar aksi ditulis manual di `globals.css` (`--order-bar-height`). Kalau tingginya berubah, toast dan ruang gulir ikut meleset.
- Galeri `/dev/ds` membaca `ds-tokens.json`, jadi harus diperbarui bersama token.
- E2e **tidak dijalankan** di fase ini. Catat hasil awalnya di awal Fase B supaya kegagalan lama tidak dikira akibat redesign.

### 7.2 Aksesibilitas

| Risiko | Penjagaan |
|---|---|
| Tanpa bingkai, batas bagian kurang terasa | Judul bagian dan urutan h1, h2, h3 tetap |
| Bayangan hilang di mode kontras tinggi | Garis transparan tetap ada |
| h3 lebih kecil di layar pekerja | Alamat dan jarak di kartu tawaran naik ke 16 px `--foreground` |
| Hitung mundur besar terlalu menarik perhatian | Pengumuman pembaca layar tidak berubah |
| Urutan visual berbeda dari urutan baca | Kalau bagian dipindah, DOM ikut dipindah |

**Belum diuji:** 768 px, zoom teks 200%, pembaca layar, HP sungguhan, browser selain Edge, keadaan kosong, galat, dan dialog terbuka. Halaman di luar sembilan ini juga belum dinilai.

---

## 8. Yang perlu diputuskan

1. **Bayangan panel aksi.** Setuju satu bayangan lembut per layar, atau tetap datar? Saran: setuju.
2. **Kartu Asisten di beranda (D411).** Pindah ke bawah kategori pertama dan mengecil, atau tetap di hero? Saran: pindah.
3. **Baris cari di HP** pada formulir pesan dan detail pesanan. Disembunyikan (hemat sekitar 60 px, seperti di `/asisten`), atau tetap? Ini menyentuh batas "perilaku". Saran: disembunyikan.
4. **Ilustrasi hero.** Main sekali paling lama 5 detik lalu diam, tambah tombol jeda, atau tetap berulang (D410)? Saran: main sekali.
5. **Rincian harga di HP** pada detail pesanan. Naik tepat di bawah banner, atau tetap di bawah Rincian? Saran: naik.
6. **Penghitung unit** di formulir pesan. Tetap hijau, atau netral selama masih nilai awal? Ini menyentuh aturan warna terkunci, jadi tidak saya masukkan ke usulan.
7. **Halaman percontohan.** Tiga halaman, atau tambah formulir pesan sebagai yang keempat? Saran: tambah.

---

## Lampiran: cara pengambilan data

- **Sesi dan data.** Sesi palsu tanpa login dan tanpa menulis data. Pesanan, saldo, alamat, dan pencairan adalah data tiruan. Jasa, kategori, dan foto dibaca dari data simulasi di API dev (hanya GET). Pola geometris pada foto berasal dari data simulasi, bukan bagian desain.
- **Tangkapan.** Satu halaman penuh, dengan tinggi layar dibuat setinggi isi, sehingga bar yang menempel tampak di ujung bawah. Gambar 390 px berkerapatan 2x. Lencana dev Next dihapus dari gambar. Ubin peta diambil dari OpenStreetMap.
- **Critique impeccable.** Dua subagen berurutan. Overlay di browser dan penyimpanan laporan impeccable tidak dijalankan.
- **Detektor.** Pemindaian kode sumber tidak menghasilkan temuan. Di halaman yang dirender, temuan yang nyata adalah lompatan judul di `/cari` dan kata "WITA" yang jatuh sendirian ke baris kedua. Jarak dan tinggi tanpa keterangan "diukur" adalah perkiraan dari gambar.
