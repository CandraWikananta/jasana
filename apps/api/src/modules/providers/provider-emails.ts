/**
 * Isi email modul provider dan pekerja. Murni menyusun teks.
 *
 * Penerimanya mengikuti peta notifikasi D58: pelamar diberi tahu saat
 * lamarannya diputus. Pemilik diberi tahu saat ada pelamar baru, karena
 * melamar adalah salah satu aksi yang memicu email ke pihak lain (D62).
 * Keputusan e-KYC dan perubahan tipe dikirim ke pemohonnya.
 */

import type { AccountEmailContent } from '../auth/account-emails';

function email(title: string, body: string, subject: string, text: string): AccountEmailContent {
  return { title, body, subject, text };
}

export function kycApprovedEmail(fullName: string): AccountEmailContent {
  return email(
    'Pendaftaran penyedia disetujui',
    'Verifikasi identitas usahamu disetujui. Kamu sekarang penyedia terverifikasi.',
    'Pendaftaran penyedia Jasana disetujui',
    `Halo ${fullName},\n\n` +
      'Dokumen verifikasi identitas usahamu sudah diperiksa dan disetujui. Kamu sekarang penyedia ' +
      'terverifikasi dan otomatis terdaftar sebagai pekerja di usahamu sendiri.\n\n' +
      'Langkah berikutnya adalah membuat jasa pertamamu.',
  );
}

export function kycRejectedEmail(fullName: string, reason: string): AccountEmailContent {
  return email(
    'Pendaftaran penyedia ditolak',
    `Alasan: ${reason}`,
    'Pendaftaran penyedia Jasana ditolak',
    `Halo ${fullName},\n\n` +
      'Pendaftaranmu sebagai penyedia belum dapat disetujui.\n\n' +
      `Alasan: ${reason}\n\n` +
      'Kamu bisa mendaftar ulang dan mengunggah dokumen yang diperbaiki.',
  );
}

export function typeUpgradeDecisionEmail(
  fullName: string,
  approved: boolean,
  reason: string | null,
): AccountEmailContent {
  const outcome = approved ? 'disetujui' : 'ditolak';
  return email(
    `Perubahan tipe usaha ${outcome}`,
    approved ? 'Tipe usahamu sekarang Usaha dengan pekerja.' : `Alasan: ${reason ?? '-'}`,
    `Pengajuan perubahan tipe usaha Jasana ${outcome}`,
    `Halo ${fullName},\n\n` +
      `Pengajuan perubahan tipe usahamu menjadi Usaha dengan pekerja ${outcome}.` +
      (approved
        ? ' Usahamu sekarang bisa menerima lamaran pekerja.'
        : `\n\nAlasan: ${reason ?? '-'}`),
  );
}

export function workerApplicationReceivedEmail(
  ownerName: string,
  applicantName: string,
): AccountEmailContent {
  return email(
    'Lamaran pekerja baru',
    `${applicantName} melamar menjadi pekerja di usahamu.`,
    'Ada lamaran pekerja baru di usahamu',
    `Halo ${ownerName},\n\n` +
      `${applicantName} melamar menjadi pekerja di usahamu. ` +
      'Periksa lamarannya di halaman Pekerja, tab Pelamar.',
  );
}

export function workerApplicationDecisionEmail(
  applicantName: string,
  businessName: string,
  approved: boolean,
  reason: string | null,
): AccountEmailContent {
  const outcome = approved ? 'disetujui' : 'ditolak';
  return email(
    `Lamaran pekerja ${outcome}`,
    approved
      ? `Kamu sekarang pekerja aktif di ${businessName}.`
      : `Lamaran ke ${businessName} ditolak.${reason ? ` Alasan: ${reason}` : ''}`,
    `Lamaranmu di ${businessName} ${outcome}`,
    `Halo ${applicantName},\n\n` +
      `Lamaranmu sebagai pekerja di ${businessName} ${outcome}.` +
      (approved
        ? ' Kamu sekarang bisa ditugaskan ke pesanan usaha ini.'
        : reason
          ? `\n\nAlasan: ${reason}`
          : ''),
  );
}
