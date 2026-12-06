/**
 * Rate limiting in-memory (PRD 5.5, H36).
 *
 * Store di memori proses, bukan Redis. Sah karena API berjalan satu
 * instance. Kalau suatu saat jadi beberapa instance, setiap instance punya
 * hitungan sendiri dan batasnya efektif berlipat.
 *
 * Limiter dibuat lewat FACTORY, tidak sebagai konstanta modul. Setiap
 * `createApp()` mendapat store baru, jadi uji yang membuat app baru tidak
 * mewarisi hitungan dari uji sebelumnya.
 *
 * Kelebihan batas dibalas 429 RATE_LIMIT_EXCEEDED dalam envelope standar,
 * lewat errorHandler, bukan teks bawaan express-rate-limit.
 */

import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env';
import { AppError } from '../lib/errors';

interface LimitOptions {
  windowMs: number;
  /** Fungsi untuk batas yang dibaca dari `platform_settings` setiap permintaan. */
  limit: number | (() => Promise<number>);
  message: string;
  /**
   * Hanya permintaan yang GAGAL (status >= 400) yang dihitung (usulan D376).
   * Dipakai login: yang dicegah adalah penebakan sandi, bukan pengguna sah
   * yang masuk dari satu NAT kampus atau masuk otomatis setelah daftar (H231).
   */
  skipSuccessfulRequests?: boolean;
}

function build(options: LimitOptions, keyGenerator?: (req: Parameters<RequestHandler>[0]) => string): RequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    ...(options.skipSuccessfulRequests ? { skipSuccessfulRequests: true } : {}),
    ...(keyGenerator ? { keyGenerator } : {}),
    handler: (_req, _res, next) => {
      next(new AppError('RATE_LIMIT_EXCEEDED', options.message));
    },
  });
}

/**
 * Profil uji beban (usulan D380, H91). k6 menembak seluruh permintaan dari satu
 * IP, jadi tanpa profil ini yang terukur adalah rate limiter, bukan API. Hanya
 * batas PER IP yang dikali; batas per akun dan per email tetap, karena skenario
 * k6 memakai banyak akun. Ditolak bersama NODE_ENV=production (config/env.ts).
 */
export const LOAD_TEST_IP_MULTIPLIER = 100;

/** Pengali batas per IP untuk profil yang sedang aktif. */
export function ipLimitMultiplier(profile: string = env.RATE_LIMIT_PROFILE): number {
  return profile === 'load-test' ? LOAD_TEST_IP_MULTIPLIER : 1;
}

/** Batas yang sudah dikali, untuk angka maupun fungsi dari `platform_settings`. */
export function scaleLimit(limit: LimitOptions['limit'], multiplier: number): LimitOptions['limit'] {
  if (multiplier === 1) return limit;
  if (typeof limit === 'number') return limit * multiplier;
  return async () => (await limit()) * multiplier;
}

/**
 * Teks log saat server mulai. `null` untuk profil standar, supaya log biasa
 * tidak berisik. Fungsi murni supaya bisa diuji.
 */
export function describeRateLimitProfile(profile: string = env.RATE_LIMIT_PROFILE): string | null {
  if (profile !== 'load-test') return null;
  return (
    `RATE_LIMIT_PROFILE=load-test AKTIF: seluruh batas per IP dikali ${LOAD_TEST_IP_MULTIPLIER} ` +
    '(global, login, daftar, lupa sandi, Asisten tamu per IP). Hanya untuk uji beban, jangan dipakai saat UAT.'
  );
}

/**
 * Dihitung per alamat IP. Pengali profil dibaca saat limiter dibuat, yaitu
 * saat `createApp()`.
 */
export function limitPerIp(options: LimitOptions): RequestHandler {
  return build({ ...options, limit: scaleLimit(options.limit, ipLimitMultiplier()) });
}

/**
 * Dihitung per AKUN. Wajib dipasang SETELAH requireAuth.
 *
 * Per akun, bukan per IP, karena yang dicegah adalah satu akun membanjiri
 * inbox. Per IP akan meloloskan penyerang yang berganti jaringan, sekaligus
 * menghukum banyak pengguna sah di balik satu NAT kampus.
 */
export function limitPerAccount(options: LimitOptions): RequestHandler {
  return build(options, (req) => `user:${req.user?.id ?? `ip:${req.ip}`}`);
}

/**
 * D118: dihitung per alamat email di body. WAJIB dipasang SETELAH validate,
 * karena di situ email sudah di-trim dan di-lowercase, sama dengan cara
 * disimpan, jadi `A@x.test` dan ` a@x.test` jatuh ke kunci yang sama.
 *
 * Kelebihannya tidak 429, tapi diteruskan ke `reply` yang membalas persis
 * seperti permintaan sah. Tanpa header RateLimit, supaya tidak ada pembeda.
 */
export function limitPerEmailSilently(
  options: Pick<LimitOptions, 'windowMs' | 'limit'>,
  reply: RequestHandler,
): RequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: false,
    legacyHeaders: false,
    keyGenerator: (req) => `email:${String(req.body.email)}`,
    handler: reply,
  });
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Nilai PRD 5.5, ditambah usulan D376 dan D377. */
export const RATE_LIMITS = {
  global: { windowMs: MINUTE, limit: 100, message: 'Terlalu banyak permintaan, coba lagi sebentar' },
  login: {
    windowMs: 15 * MINUTE,
    limit: 10,
    message: 'Terlalu banyak percobaan masuk yang gagal, coba lagi dalam 15 menit',
    skipSuccessfulRequests: true,
  },
  // Usulan D376 (H143). 30 per jam cukup untuk 30 responden UAT dari satu NAT.
  register: {
    windowMs: HOUR,
    limit: 30,
    message: 'Terlalu banyak pendaftaran dari jaringan ini, coba lagi dalam satu jam',
  },
  // Usulan D377 (H146). Per akun, semua permintaan dihitung: yang dicegah adalah
  // menebak sandi lama dari sesi yang dicuri.
  changePassword: {
    windowMs: 15 * MINUTE,
    limit: 5,
    message: 'Terlalu banyak percobaan ganti kata sandi, coba lagi dalam 15 menit',
  },
  forgotPassword: {
    windowMs: HOUR,
    limit: 3,
    message: 'Terlalu banyak permintaan atur ulang kata sandi, coba lagi nanti',
  },
  resendVerification: {
    windowMs: MINUTE,
    limit: 1,
    message: 'Tunggu satu menit sebelum meminta tautan verifikasi lagi',
  },
  emailChange: {
    windowMs: DAY,
    limit: 3,
    message: 'Batas permintaan penggantian email hari ini sudah tercapai',
  },
  chatRegistered: {
    windowMs: HOUR,
    limit: 30,
    message: 'Batas 30 pesan ke Asisten Jasana per jam sudah tercapai, coba lagi nanti',
  },
} as const satisfies Record<string, LimitOptions>;

/** D118. Tanpa pesan karena kelebihannya tidak pernah dibalas sebagai galat. */
export const FORGOT_PASSWORD_PER_EMAIL = { windowMs: HOUR, limit: 3 } as const;
