-- W9a. Peran penerima notifikasi [usulan D369, D370]
-- ------------------------------------------------------------
-- Satu notifikasi order bisa dikirim ke pelanggan, pemilik usaha, dan pekerja,
-- dan satu akun bisa memegang beberapa peran. Peran ditulis saat baris dibuat,
-- supaya frontend bisa menentukan halaman tujuan tanpa membaca judul.
-- Nullable dan TANPA backfill: baris EMAIL tidak memakainya, dan baris lama
-- hanya bisa ditebak dari judul (tawaran, penanggung jawab lama).
CREATE TYPE "notification_recipient_role" AS ENUM ('CLIENT', 'PROVIDER', 'WORKER', 'OFFERED_WORKER', 'ADMIN');

ALTER TABLE "notifications" ADD COLUMN "recipient_role" "notification_recipient_role";
