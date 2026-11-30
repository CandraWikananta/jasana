/**
 * Snapshot dan pemulihan `npm run sim:online` (H190, usulan D315).
 *
 * Snapshot ditulis ke berkas SEBELUM script mengubah apa pun, supaya nilai asli
 * tetap bisa dipulihkan walaupun prosesnya dimatikan paksa (`--pulihkan`).
 *
 * Pemulihan langsung lewat basis data, bukan lewat API, karena PATCH
 * /workers/me/availability tidak bisa mengembalikan lokasi NULL maupun
 * `location_updated_at` lama. Aman karena `setAvailability` hanya UPDATE baris
 * tanpa state di memori server. Aturannya:
 *   - hanya baris pekerja yang akunnya @sim.jasana.test
 *   - bersyarat (compare-and-set di WHERE): toggle dimatikan hanya kalau masih
 *     menyala, lokasi dikembalikan hanya kalau koordinatnya masih yang ditulis
 *     script. Nilai yang diubah pihak lain selama script berjalan (SLA miss,
 *     toggle manual saat demo, watchPosition) tidak ditimpa, hanya dilaporkan
 *   - satu transaksi, dan menolak NODE_ENV=production
 */

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Prisma, type PrismaClient } from '@jasana/database';
import { SIM_DOMAIN } from './lib';

export interface SnapshotWorker {
  id: string;
  name: string;
  email: string;
  isAvailable: boolean;
  /** Decimal sebagai string supaya tidak ada galat pembulatan di berkas. */
  latitude: string | null;
  longitude: string | null;
  locationUpdatedAt: string | null;
  /**
   * Koordinat yang dikirim script saat menyalakan toggle, sebagai string desimal.
   * Jangan number: filter Decimal dengan float JS (misalnya -8.69441276) tidak
   * cocok dengan nilai Decimal(10,8) yang sama, sehingga lokasi tidak pernah pulih.
   */
  setLatitude: string;
  setLongitude: string;
}

export interface OnlineSnapshot {
  version: 1;
  database: string;
  createdAt: string;
  workers: SnapshotWorker[];
}

export interface FieldResult {
  dipulihkan: number;
  /** Nilainya sudah sama dengan snapshot, tidak perlu ditulis. */
  sesuai: number;
  dilewati: { name: string; alasan: string }[];
}

export interface RestoreResult {
  toggle: FieldResult;
  lokasi: FieldResult;
  bukanSimulasi: string[];
}

/** `<tmp>/jasana-sim-online/<host>-<db>.json`: dev dan test punya berkas sendiri. */
export function snapshotPath(databaseUrl: string, dir = join(tmpdir(), 'jasana-sim-online')): string {
  const url = new URL(databaseUrl);
  const db = url.pathname.replace(/^\//, '') || 'postgres';
  const safe = `${url.hostname}-${url.port || '5432'}-${db}`.replace(/[^a-zA-Z0-9._-]/g, '_');
  return join(dir, `${safe}.json`);
}

export function writeSnapshot(path: string, snapshot: OnlineSnapshot): void {
  mkdirSync(join(path, '..'), { recursive: true });
  // flag wx: gagal kalau berkas sudah ada, jadi snapshot lama tidak pernah tertimpa.
  writeFileSync(path, JSON.stringify(snapshot, null, 2), { flag: 'wx' });
}

export function readSnapshot(path: string): OnlineSnapshot | null {
  if (!existsSync(path)) return null;
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as OnlineSnapshot;
  if (parsed.version !== 1 || !Array.isArray(parsed.workers)) throw new Error(`Berkas snapshot ${path} tidak dikenali.`);
  return parsed;
}

export function removeSnapshot(path: string): void {
  rmSync(path, { force: true });
}

const emptyField = (): FieldResult => ({ dipulihkan: 0, sesuai: 0, dilewati: [] });

export async function restoreSnapshot(prisma: PrismaClient, snapshot: OnlineSnapshot): Promise<RestoreResult> {
  if (process.env.NODE_ENV === 'production') throw new Error('Pemulihan sim:online menolak berjalan di NODE_ENV=production.');

  const result: RestoreResult = { toggle: emptyField(), lokasi: emptyField(), bukanSimulasi: [] };
  const simUser = { user: { email: { endsWith: SIM_DOMAIN } } };

  await prisma.$transaction(async (tx) => {
    const simIds = new Set(
      (await tx.providerWorker.findMany({ where: { id: { in: snapshot.workers.map((w) => w.id) }, ...simUser }, select: { id: true } })).map((r) => r.id),
    );

    for (const w of snapshot.workers) {
      if (!simIds.has(w.id)) {
        result.bukanSimulasi.push(w.name);
        continue;
      }

      // Toggle: hanya yang semula mati yang perlu dimatikan lagi.
      if (!w.isAvailable) {
        const off = await tx.providerWorker.updateMany({ where: { id: w.id, isAvailable: true, ...simUser }, data: { isAvailable: false } });
        if (off.count === 1) result.toggle.dipulihkan += 1;
        else result.toggle.sesuai += 1;
      } else {
        const now = await tx.providerWorker.findUniqueOrThrow({ where: { id: w.id }, select: { isAvailable: true } });
        if (now.isAvailable) result.toggle.sesuai += 1;
        else result.toggle.dilewati.push({ name: w.name, alasan: 'toggle dimatikan pihak lain selama script berjalan (misalnya SLA miss)' });
      }

      // Lokasi: hanya kalau koordinatnya masih persis yang ditulis script.
      const back = await tx.providerWorker.updateMany({
        where: {
          id: w.id,
          currentLatitude: new Prisma.Decimal(w.setLatitude),
          currentLongitude: new Prisma.Decimal(w.setLongitude),
          ...simUser,
        },
        data: {
          currentLatitude: w.latitude,
          currentLongitude: w.longitude,
          locationUpdatedAt: w.locationUpdatedAt ? new Date(w.locationUpdatedAt) : null,
        },
      });
      if (back.count === 1) result.lokasi.dipulihkan += 1;
      else result.lokasi.dilewati.push({ name: w.name, alasan: 'lokasi sudah diubah pihak lain selama script berjalan' });
    }
  });

  return result;
}

export function describeRestore(result: RestoreResult): string {
  const line = (label: string, f: FieldResult) =>
    `  ${label}: ${f.dipulihkan} dipulihkan, ${f.sesuai} sudah sesuai, ${f.dilewati.length} dilewati karena sudah berubah` +
    f.dilewati.map((d) => `\n    - ${d.name}: ${d.alasan}`).join('');
  return [
    line('Toggle', result.toggle),
    line('Lokasi', result.lokasi),
    ...(result.bukanSimulasi.length ? [`  Tidak disentuh (bukan akun ${SIM_DOMAIN}): ${result.bukanSimulasi.join(', ')}`] : []),
  ].join('\n');
}
