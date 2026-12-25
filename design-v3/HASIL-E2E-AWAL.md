# Hasil awal e2e (sebelum Fase B)

Dijalankan 26 Desember 2026, 00.30 sampai 00.44 WITA, di commit `a7e8efe` branch `design/v3`, **sebelum kode apa pun diubah**. Cara: `npx playwright test <berkas> --workers=1`, satu berkas per kali. Berkas yang gagal diulang sekali.

**154 uji: 151 lulus, 1 gagal, 2 dilewati.**

| Berkas | Lulus | Gagal | Dilewati |
|---|---|---|---|
| admin-r3 | 12 | | |
| akun-r4 | 16 | | |
| asisten | 23 | | |
| asisten-klaim | 6 | | |
| asisten-widget | 8 | | |
| beranda | 10 | | |
| editor-jasa | 6 | 1 | |
| formulir-ditinggalkan | 4 | | |
| kelola-pekerja | 10 | | 2 |
| komponen-r1 | 6 | | |
| notifikasi | 7 | | |
| pekerja-desktop | 4 | | |
| pendaftaran-penyedia | 3 | | |
| pengembalian-dana | 5 | | |
| perapian | 14 | | |
| sesi (login akun simulasi) | 6 | | |
| tidak-ditemukan | 4 | | |
| usulan | 7 | | |

- **Gagal dua kali, jadi kegagalan lama:** `editor-jasa.e2e.ts`, "Back browser dicegat: Tetap di sini menjaga isian, Back lagi tetap dicegat, Tinggalkan kembali ke halaman sebelumnya". Dialog "Tinggalkan halaman ini?" tidak muncul dalam 15 detik.
- **Dilewati:** dua uji lamaran di `kelola-pekerja.e2e.ts`, karena usaha uji di data dev belum punya jasa tayang.
