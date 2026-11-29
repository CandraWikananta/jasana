/**
 * Perlengkapan uji integrasi yang menyentuh basis data sungguhan.
 *
 * Dipakai dengan `describe.skipIf(!hasTestDatabase)`. Lihat tests/setup.ts
 * untuk cara `TEST_DATABASE_URL` dipasang dan pengamannya.
 */

import { randomInt } from 'node:crypto';
import type { Express } from 'express';
import request from 'supertest';
import { expect, vi, type MockInstance } from 'vitest';
import { prisma } from '@jasana/database';
import { mailer, type MailMessage } from '../../src/lib/mailer';
import { settleDeliveries } from '../../src/modules/notifications/email-outbox';
import { SETTING_KEYS } from '../../src/modules/settings/settings.service';

export const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);

if (!hasTestDatabase) {
  console.warn(
    '[uji] TEST_DATABASE_URL kosong, uji integrasi basis data DILEWATI. ' +
      'Lihat .env.example untuk menyiapkannya.',
  );
}

/**
 * Mengosongkan tabel Fase 1 dan Fase 2. `DELETE`, bukan `TRUNCATE ...
 * CASCADE`: TRUNCATE users CASCADE ikut mengosongkan `platform_settings`
 * lewat kolom `updated_by`, padahal tabel itu nanti berisi parameter yang
 * diisi seed.
 *
 * Urutannya mengikuti foreign key `restrict`: `provider_workers.user_id`
 * menahan users, dan `listings.subcategory_id` menahan subcategories.
 * Katalog hanya dihapus yang slug-nya berawalan `uji-`, yaitu yang dibuat
 * uji, bukan hasil seed.
 */
/** Kunci PRD 3.5 yang tidak dibaca server, ditulis langsung oleh test penolakannya. */
const UNREGISTERED_SETTING_KEYS = ['access_token_ttl_minutes', 'refresh_token_ttl_days', 'worker_location_move_threshold_meters', 'worker_location_max_interval_minutes'];

export async function resetDatabase(): Promise<void> {
  // H173: email latar dari kasus sebelumnya dibiarkan selesai dulu, kalau tidak update statusnya mencetak prisma:error.
  await settleDeliveries();
  await prisma.$transaction([
    // Sesi tamu (user_id NULL) tidak ikut terhapus cascade dari users (9b).
    prisma.chatSession.deleteMany(),
    prisma.notification.deleteMany(),
    // wallet_transactions.wallet_id restrict, jadi ledger dihapus sebelum wallet (7b).
    prisma.walletTransaction.deleteMany(),
    // withdrawals.wallet_id restrict (8b).
    prisma.withdrawal.deleteMany(),
    prisma.webhookEvent.deleteMany(),
    // refunds.order_id, payment_id, dan initiated_by restrict (8c).
    prisma.refund.deleteMany(),
    // Order merujuk listing, pekerja, dan user. Fase 5 membuatnya langsung untuk uji in-flight.
    // payments.order_id dan disputes.order_id restrict, jadi dihapus sebelum order (Fase 6, 7c).
    prisma.payment.deleteMany(),
    prisma.dispute.deleteMany(),
    // reviews.order_id restrict. Snapshot chatbot membaca ulasan yang diberikan (9c).
    prisma.review.deleteMany(),
    prisma.order.deleteMany(),
    prisma.workerListing.deleteMany(),
    prisma.providerWorker.deleteMany(),
    prisma.listing.deleteMany(),
    prisma.subcategory.deleteMany({ where: { slug: { startsWith: 'uji-' } } }),
    prisma.category.deleteMany({ where: { slug: { startsWith: 'uji-' } } }),
    prisma.wallet.deleteMany(),
    prisma.kycDocument.deleteMany(),
    prisma.providerProfile.deleteMany(),
    prisma.platformSetting.deleteMany({
      // Sesi 10c: seluruh kunci terdaftar, karena PATCH /admin/settings bisa menulis kunci mana pun.
      where: { key: { in: [...SETTING_KEYS, ...UNREGISTERED_SETTING_KEYS] } },
    }),
    prisma.refreshToken.deleteMany(),
    prisma.verificationToken.deleteMany(),
    prisma.userAddress.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

/**
 * Menyadap email keluar. Basis data hanya menyimpan HASH token, jadi satu-
 * satunya cara uji mendapatkan token mentah adalah dari isi email, persis
 * seperti pengguna sungguhan.
 */
export function captureEmails(): { sent: MailMessage[]; spy: MockInstance } {
  const sent: MailMessage[] = [];
  const spy = vi.spyOn(mailer, 'send').mockImplementation(async (message) => {
    sent.push(message);
  });
  return { sent, spy };
}

/** Token 64 hex dari tautan di isi email. */
export function tokenFrom(message: MailMessage | undefined): string {
  const match = message?.text.match(/token=([0-9a-f]{64})/);
  if (!match) throw new Error(`Email tidak memuat token: ${message?.text ?? '(tidak ada email)'}`);
  return match[1]!;
}

export function lastEmailTo(sent: MailMessage[], address: string): MailMessage | undefined {
  return sent.filter((message) => message.to === address).at(-1);
}

export interface TestUser {
  id: string;
  email: string;
  phone: string;
  password: string;
}

let sequence = 0;

export function newUserInput(overrides: Partial<Omit<TestUser, 'id'>> = {}) {
  sequence += 1;
  return {
    full_name: `Pengguna Uji ${sequence}`,
    email: `pengguna${sequence}.${randomInt(1e9)}@jasana.test`,
    // Sembilan digit acak di belakang 0812, lolos regex +628\d{7,11}.
    phone: `0812${String(randomInt(1e8, 1e9))}`,
    password: 'password-uji-123',
    ...overrides,
  };
}

export async function registerUser(
  app: Express,
  overrides: Partial<Omit<TestUser, 'id'>> = {},
): Promise<TestUser> {
  const input = newUserInput(overrides);
  const response = await request(app).post('/api/v1/auth/register').send(input);
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return {
    id: response.body.data.user.id,
    email: input.email,
    phone: response.body.data.user.phone,
    password: input.password,
  };
}

export interface SessionTokens {
  access_token: string;
  refresh_token: string;
}

export async function loginUser(
  app: Express,
  user: Pick<TestUser, 'email' | 'password'>,
  userAgent = 'uji-vitest',
): Promise<SessionTokens> {
  const response = await request(app)
    .post('/api/v1/auth/login')
    .set('User-Agent', userAgent)
    .send({ email: user.email, password: user.password });
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  return response.body.data;
}

export function refreshWith(app: Express, refreshToken: string, userAgent = 'uji-vitest') {
  return request(app)
    .post('/api/v1/auth/refresh')
    .set('User-Agent', userAgent)
    .send({ refresh_token: refreshToken });
}

export function bearer(token: string): [string, string] {
  return ['Authorization', `Bearer ${token}`];
}
