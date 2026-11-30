/**
 * Pemulihan snapshot `sim:online` (H190, usulan D315): nilai asli kembali, nilai
 * yang diubah pihak lain dilewati, dan akun di luar @sim tidak pernah tersentuh.
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '@jasana/database';
import { SIM_DOMAIN } from '../scripts/sim/lib';
import {
  readSnapshot, removeSnapshot, restoreSnapshot, snapshotPath, writeSnapshot, type OnlineSnapshot, type SnapshotWorker,
} from '../scripts/sim/online-snapshot';
import { hasTestDatabase, resetDatabase } from './helpers/integration';
import { newProvider, newUser, RENON } from './helpers/orders';

describe('snapshotPath', () => {
  it('membedakan host dan basis data, dan aman sebagai nama berkas', () => {
    const dev = snapshotPath('postgresql://u:p@db.abc.supabase.co:5432/postgres?sslmode=require', '/tmp/x');
    const test = snapshotPath('postgresql://u:p@localhost:5432/jasana_test', '/tmp/x');
    expect(dev).not.toBe(test);
    expect(dev).toMatch(/db\.abc\.supabase\.co-5432-postgres\.json$/);
    expect(test).toMatch(/localhost-5432-jasana_test\.json$/);
  });
});

describe('berkas snapshot', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sim-online-uji-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('tidak pernah menimpa snapshot lama, dan bisa dibaca ulang', () => {
    const path = join(dir, 'a.json');
    const snap: OnlineSnapshot = { version: 1, database: 'x', createdAt: '2026-11-30T00:00:00.000Z', workers: [] };
    writeSnapshot(path, snap);
    expect(() => writeSnapshot(path, { ...snap, createdAt: 'baru' })).toThrow();
    expect(readSnapshot(path)?.createdAt).toBe(snap.createdAt);
    removeSnapshot(path);
    expect(readSnapshot(path)).toBeNull();
  });
});

describe.skipIf(!hasTestDatabase)('restoreSnapshot', () => {
  beforeEach(resetDatabase);

  // Delapan desimal seperti data sungguhan: angka float JS tidak sama persis dengan Decimal(10,8).
  const SET = { lat: '-8.69441276', lng: '115.20185776' };
  const OLD_TIME = new Date('2026-11-20T01:02:03.000Z');

  /** Pekerja yang barisnya sudah diubah script: toggle menyala di SET. */
  async function scriptTouched(email: string | null, before: { isAvailable: boolean; lat: number | null; lng: number | null; at: Date | null }) {
    const { owner, worker } = await newProvider();
    const user = await newUser();
    if (email) await prisma.user.update({ where: { id: user.id }, data: { email } });
    const w = await worker(user);
    await prisma.providerWorker.update({
      where: { id: w.workerId },
      // Seperti API: koordinat datang sebagai number dari body JSON.
      data: { isAvailable: true, currentLatitude: Number(SET.lat), currentLongitude: Number(SET.lng), locationUpdatedAt: new Date() },
    });
    const entry: SnapshotWorker = {
      id: w.workerId, name: email ?? 'bukan-sim', email: email ?? 'x', isAvailable: before.isAvailable,
      latitude: before.lat === null ? null : String(before.lat), longitude: before.lng === null ? null : String(before.lng),
      locationUpdatedAt: before.at?.toISOString() ?? null, setLatitude: SET.lat, setLongitude: SET.lng,
    };
    return { workerId: w.workerId, ownerId: owner.workerId, entry };
  }

  const row = (id: string) =>
    prisma.providerWorker.findUniqueOrThrow({ where: { id }, select: { isAvailable: true, currentLatitude: true, currentLongitude: true, locationUpdatedAt: true } });
  const snap = (workers: SnapshotWorker[]): OnlineSnapshot => ({ version: 1, database: 'localhost', createdAt: new Date().toISOString(), workers });

  it('toggle mati dan lokasi lama kembali persis, termasuk lokasi NULL', async () => {
    const a = await scriptTouched(`pekerja.a.1${SIM_DOMAIN}`, { isAvailable: false, lat: RENON.lat, lng: RENON.lng, at: OLD_TIME });
    const b = await scriptTouched(`pekerja.b.1${SIM_DOMAIN}`, { isAvailable: false, lat: null, lng: null, at: null });

    const result = await restoreSnapshot(prisma, snap([a.entry, b.entry]));

    expect(result.toggle).toMatchObject({ dipulihkan: 2, dilewati: [] });
    expect(result.lokasi).toMatchObject({ dipulihkan: 2, dilewati: [] });
    const ra = await row(a.workerId);
    expect(ra.isAvailable).toBe(false);
    expect(ra.currentLatitude?.toNumber()).toBe(RENON.lat);
    expect(ra.currentLongitude?.toNumber()).toBe(RENON.lng);
    expect(ra.locationUpdatedAt?.toISOString()).toBe(OLD_TIME.toISOString());
    expect(await row(b.workerId)).toEqual({ isAvailable: false, currentLatitude: null, currentLongitude: null, locationUpdatedAt: null });
  });

  it('nilai yang diubah pihak lain selama script berjalan dilewati dan dilaporkan', async () => {
    // Semula menyala, lalu kena SLA miss: toggle tidak dinyalakan kembali.
    const a = await scriptTouched(`pekerja.a.2${SIM_DOMAIN}`, { isAvailable: true, lat: RENON.lat, lng: RENON.lng, at: OLD_TIME });
    // Semula mati, lalu pekerjanya sendiri pindah tempat lewat watchPosition.
    const b = await scriptTouched(`pekerja.b.2${SIM_DOMAIN}`, { isAvailable: false, lat: RENON.lat, lng: RENON.lng, at: OLD_TIME });
    // Semula mati, lalu sudah dimatikan presence-sweep: tidak dihitung dipulihkan.
    const c = await scriptTouched(`pekerja.c.2${SIM_DOMAIN}`, { isAvailable: false, lat: RENON.lat, lng: RENON.lng, at: OLD_TIME });
    await prisma.providerWorker.update({ where: { id: a.workerId }, data: { isAvailable: false } });
    await prisma.providerWorker.update({ where: { id: b.workerId }, data: { currentLatitude: -8.7, currentLongitude: 115.17 } });
    await prisma.providerWorker.update({ where: { id: c.workerId }, data: { isAvailable: false } });

    const result = await restoreSnapshot(prisma, snap([a.entry, b.entry, c.entry]));

    expect(result.toggle.dilewati.map((d) => d.name)).toEqual([a.entry.name]);
    expect(result.toggle.dipulihkan).toBe(1);
    expect(result.toggle.sesuai).toBe(1);
    expect(result.lokasi.dilewati.map((d) => d.name)).toEqual([b.entry.name]);
    expect(result.lokasi.dipulihkan).toBe(2);
    expect((await row(a.workerId)).isAvailable).toBe(false);
    const rb = await row(b.workerId);
    expect(rb.isAvailable).toBe(false);
    expect(rb.currentLatitude?.toNumber()).toBe(-8.7);
  });

  it('akun di luar @sim tidak tersentuh walaupun ada di snapshot', async () => {
    const x = await scriptTouched(null, { isAvailable: false, lat: null, lng: null, at: null });
    const before = await row(x.workerId);

    const result = await restoreSnapshot(prisma, snap([x.entry]));

    expect(result.bukanSimulasi).toEqual([x.entry.name]);
    expect(result.toggle.dipulihkan + result.lokasi.dipulihkan).toBe(0);
    expect(await row(x.workerId)).toEqual(before);
  });

  it('menolak berjalan di NODE_ENV=production', async () => {
    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await expect(restoreSnapshot(prisma, snap([]))).rejects.toThrow(/production/);
    } finally {
      process.env.NODE_ENV = original;
    }
  });
});
