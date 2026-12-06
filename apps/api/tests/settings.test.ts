/**
 * H89: getNumberSetting menerima 0 hanya untuk kunci yang nol-nya bermakna.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '@jasana/database';
import { createApp } from '../src/app';
import { getNumberSetting } from '../src/modules/settings/settings.service';
import { hasTestDatabase, resetDatabase } from './helpers/integration';

describe.skipIf(!hasTestDatabase)('getNumberSetting', () => {
  const set = (key: string, value: unknown) =>
    prisma.platformSetting.upsert({ where: { key }, create: { key, value: value as never }, update: { value: value as never } });

  beforeEach(resetDatabase);

  it('schedule_conflict_buffer_minutes boleh 0', async () => {
    await set('schedule_conflict_buffer_minutes', 0);
    expect(await getNumberSetting('schedule_conflict_buffer_minutes')).toBe(0);
  });

  it('kunci lain yang bernilai 0, negatif, atau string kosong jatuh ke default', async () => {
    await set('kyc_document_max_size_mb', 0);
    expect(await getNumberSetting('kyc_document_max_size_mb')).toBe(5);
    await set('schedule_conflict_buffer_minutes', -5);
    expect(await getNumberSetting('schedule_conflict_buffer_minutes')).toBe(30);
    // Number('') bernilai 0, jadi string kosong tidak boleh lolos sebagai nol.
    await set('schedule_conflict_buffer_minutes', '');
    expect(await getNumberSetting('schedule_conflict_buffer_minutes')).toBe(30);
  });

  it('tanpa baris memakai default PRD', async () => {
    expect(await getNumberSetting('schedule_conflict_buffer_minutes')).toBe(30);
  });
});

describe.skipIf(!hasTestDatabase)('GET /settings publik (usulan D332)', () => {
  beforeEach(resetDatabase);

  it('tanpa login, tepat enam kunci berisi nilai efektif, tanpa data admin (D332, usulan D357)', async () => {
    await prisma.platformSetting.upsert({
      where: { key: 'withdrawal_admin_fee' },
      create: { key: 'withdrawal_admin_fee', value: 7000 },
      update: { value: 7000 },
    });
    const res = await request(createApp()).get('/api/v1/settings');
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data).toEqual({
      withdrawal_min_amount: 50000,
      withdrawal_admin_fee: 7000,
      order_message_max_length: 2000,
      dispute_evidence_max_size_mb: 5,
      kyc_document_max_size_mb: 5,
      listing_faq_max_items: 10,
    });
  });

  it('listing_faq_max_items mengikuti nilai yang diatur admin (usulan D357)', async () => {
    await prisma.platformSetting.create({ data: { key: 'listing_faq_max_items', value: 4 } });
    const res = await request(createApp()).get('/api/v1/settings');
    expect(res.body.data.listing_faq_max_items).toBe(4);
  });
});
