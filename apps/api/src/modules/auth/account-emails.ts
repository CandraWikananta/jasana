/**
 * Isi email akun. Murni menyusun teks, tidak menyentuh basis data.
 *
 * Tautan mengarah ke frontend (`APP_BASE_URL`), bukan langsung ke API.
 * Frontend yang memanggil `POST /auth/...` dengan token dari query string.
 * Kalau tautan langsung memicu aksi lewat GET, pemindai tautan di layanan
 * email (yang membuka setiap tautan untuk memeriksa malware) akan memakai
 * tokennya sebelum pemiliknya sempat mengklik.
 *
 * `title` dan `body` adalah ringkasan yang disimpan ke tabel `notifications`
 * dan TIDAK BOLEH memuat token. `subject` dan `text` hanya dikirim.
 */

import { env } from '../../config/env';

export interface AccountEmailContent {
  title: string;
  body: string;
  subject: string;
  text: string;
}

function link(path: string, token: string): string {
  const url = new URL(path, env.APP_BASE_URL);
  url.searchParams.set('token', token);
  return url.toString();
}

export function emailVerificationEmail(fullName: string, token: string): AccountEmailContent {
  return {
    title: 'Verifikasi alamat email',
    body: 'Tautan verifikasi dikirim ke alamat email akun.',
    subject: 'Verifikasi alamat email Jasana',
    text:
      `Halo ${fullName},\n\n` +
      'Klik tautan berikut untuk memverifikasi alamat emailmu. ' +
      'Tautan berlaku 24 jam.\n\n' +
      `${link('/verifikasi-email', token)}\n\n` +
      'Kalau kamu tidak mendaftar di Jasana, abaikan email ini.',
  };
}

export function passwordResetEmail(fullName: string, token: string): AccountEmailContent {
  return {
    title: 'Permintaan atur ulang kata sandi',
    body: 'Tautan atur ulang kata sandi dikirim ke alamat email akun.',
    subject: 'Atur ulang kata sandi Jasana',
    text:
      `Halo ${fullName},\n\n` +
      'Ada permintaan untuk mengganti kata sandi akunmu. Tautan berikut ' +
      'berlaku 1 jam dan hanya bisa dipakai sekali.\n\n' +
      `${link('/atur-ulang-sandi', token)}\n\n` +
      'Kalau bukan kamu yang meminta, abaikan email ini. Kata sandimu tidak berubah.',
  };
}

export function emailChangeConfirmationEmail(
  fullName: string,
  newEmail: string,
  token: string,
): AccountEmailContent {
  return {
    title: 'Konfirmasi alamat email baru',
    body: `Tautan konfirmasi dikirim ke ${newEmail}.`,
    subject: 'Konfirmasi alamat email baru Jasana',
    text:
      `Halo ${fullName},\n\n` +
      `Klik tautan berikut untuk menjadikan ${newEmail} alamat email akun Jasana milikmu. ` +
      'Tautan berlaku 24 jam. Sampai dikonfirmasi, alamat lama tetap dipakai.\n\n' +
      `${link('/konfirmasi-email', token)}`,
  };
}

/** D64 pengaman ketiga: pemberitahuan ke alamat LAMA. */
export function emailChangeNoticeEmail(fullName: string, newEmail: string): AccountEmailContent {
  const text =
    `Halo ${fullName},\n\n` +
    `Ada permintaan untuk mengganti alamat email akun Jasana milikmu menjadi ${newEmail}. ` +
    'Alamat ini tetap aktif sampai alamat baru dikonfirmasi.\n\n' +
    'Kalau bukan kamu yang meminta, segera masuk dan batalkan permintaan ' +
    'penggantian email, lalu ganti kata sandimu.';
  return {
    title: 'Permintaan penggantian email',
    body: `Ada permintaan mengganti email akun menjadi ${newEmail}.`,
    subject: 'Permintaan penggantian email akun Jasana',
    text,
  };
}
