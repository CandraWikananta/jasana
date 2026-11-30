/**
 * Pekerja simulasi online untuk demo dan asistensi (usulan D303, H92, H141, H190).
 *
 *   npm run sim:online -- [--api http://localhost:3000] [--jumlah 8] [--sekali]
 *   npm run sim:online -- --pulihkan
 *
 * Bertindak sebagai klien biasa terhadap server yang SUDAH berjalan: menyalakan
 * toggle lewat PATCH /workers/me/availability, membuka Socket.IO, dan mengirim
 * `worker:presence` tiap 2 menit. Server tidak diubah, jadi jalan dengan gateway
 * fake maupun xendit.
 *
 * Berhenti: Ctrl+C, Ctrl+Break, menutup jendela, atau ketik `q` lalu Enter. Toggle
 * dan lokasi terakhir dikembalikan ke nilai sebelum script menyala (usulan D315).
 * Snapshot nilai asli ditulis ke berkas SEBELUM apa pun diubah, jadi kalau proses
 * dimatikan paksa (Stop-Process, Task Manager), jalankan `--pulihkan`. Script
 * menolak menyala selama berkas snapshot lama masih ada, supaya nilai buatan
 * script tidak pernah terekam sebagai nilai asli.
 *
 * Dijalankan `node --import tsx`, bukan lewat CLI `tsx`: induk tsx hanya menunggu
 * 30 ms sebelum meneruskan SIGINT ke proses anak, dan di Windows penerusan itu
 * berarti TerminateProcess, sehingga pemulihan tidak sempat jalan (H190).
 *
 * Tanpa login: POST /auth/login dibatasi 10 kali per 15 menit per IP dan login
 * sukses ikut dihitung, sedangkan demo memakai localhost yang sama. Access token
 * ditandatangani langsung dengan JWT_SECRET dari `.env` (pola tests/helpers),
 * dibuat ulang setiap kali dipakai. Socket hanya memeriksa token saat handshake,
 * jadi koneksi yang sudah tersambung tidak putus saat token kedaluwarsa.
 *
 * Pengaman: menolak NODE_ENV=production (sim/env dan pemulihan), hanya akun
 * @sim.jasana.test. Basis data hanya dibaca, kecuali pemulihan snapshot akun @sim.
 */

import './sim/env';
import { createInterface } from 'node:readline';
import { io, type Socket } from 'socket.io-client';
import { prisma } from '@jasana/database';
import { signAccessToken } from '../src/lib/jwt';
import { SIM_DOMAIN } from './sim/lib';
import {
  describeRestore, readSnapshot, removeSnapshot, restoreSnapshot, snapshotPath, writeSnapshot, type OnlineSnapshot,
} from './sim/online-snapshot';

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const API = (flag('api') ?? `http://localhost:${process.env.PORT ?? 3000}`).replace(/\/$/, '');
const JUMLAH = Number(flag('jumlah') ?? 8);
const SEKALI = args.includes('--sekali');
const PULIHKAN = args.includes('--pulihkan');
const HEARTBEAT_MS = 2 * 60_000;
const SNAPSHOT = snapshotPath(process.env.DATABASE_URL ?? '');

interface SimWorker {
  id: string;
  userId: string;
  email: string;
  name: string;
  role: 'CLIENT' | 'ADMIN';
  providerProfileId: string | null;
  /** Koordinat yang dikirim saat menyalakan: lokasi terakhir, kalau kosong basis usaha. */
  lat: number;
  lng: number;
  /** Sama dengan lat/lng, sebagai string desimal untuk snapshot (lihat online-snapshot.ts). */
  setLatitude: string;
  setLongitude: string;
  isAvailable: boolean;
  latitude: string | null;
  longitude: string | null;
  locationUpdatedAt: string | null;
}

async function pickWorkers(): Promise<SimWorker[]> {
  const rows = await prisma.providerWorker.findMany({
    where: {
      membershipStatus: 'ACTIVE',
      acceptsAssignments: true,
      user: { email: { endsWith: SIM_DOMAIN }, isActive: true },
      providerProfile: { verificationStatus: 'VERIFIED' },
      listings: { some: { listing: { supportsAvailableNow: true, status: 'ACTIVE', deletedAt: null } } },
    },
    select: {
      id: true, userId: true, displayName: true, isOwner: true, isAvailable: true,
      currentLatitude: true, currentLongitude: true, locationUpdatedAt: true,
      user: { select: { role: true, email: true } },
      providerProfile: { select: { id: true, baseLatitude: true, baseLongitude: true, user: { select: { email: true } } } },
    },
    orderBy: [{ providerProfileId: 'asc' }, { createdAt: 'asc' }],
  });
  // Bergiliran antar usaha supaya yang online tersebar ke banyak jasa; dingin-jaya (kasus demo live order) lebih dulu.
  const byProvider = new Map<string, typeof rows>();
  for (const row of rows) byProvider.set(row.providerProfile.id, [...(byProvider.get(row.providerProfile.id) ?? []), row]);
  const groups = [...byProvider.values()].sort(
    (a, b) => Number(b[0]!.providerProfile.user.email.startsWith('pemilik.dingin-jaya')) - Number(a[0]!.providerProfile.user.email.startsWith('pemilik.dingin-jaya')),
  );
  const picked: typeof rows = [];
  for (let round = 0; picked.length < JUMLAH && groups.some((g) => g.length > round); round += 1) {
    for (const g of groups) if (g[round] && picked.length < JUMLAH) picked.push(g[round]!);
  }
  return picked.flatMap((w) => {
    const lat = w.currentLatitude ?? w.providerProfile.baseLatitude;
    const lng = w.currentLongitude ?? w.providerProfile.baseLongitude;
    if (!lat || !lng) return [];
    return [{
      id: w.id, userId: w.userId, email: w.user.email, name: w.displayName, role: w.user.role,
      providerProfileId: w.isOwner ? w.providerProfile.id : null, lat: lat.toNumber(), lng: lng.toNumber(),
      setLatitude: lat.toString(), setLongitude: lng.toString(),
      isAvailable: w.isAvailable,
      latitude: w.currentLatitude?.toString() ?? null,
      longitude: w.currentLongitude?.toString() ?? null,
      locationUpdatedAt: w.locationUpdatedAt?.toISOString() ?? null,
    }];
  });
}

const tokenFor = (w: SimWorker) =>
  signAccessToken({ user_id: w.userId, role: w.role, provider_profile_id: w.providerProfileId, worker_id: w.id });

async function api(w: SimWorker, method: string, path: string, body?: unknown) {
  const res = await fetch(`${API}/api/v1${path}`, {
    method,
    headers: { authorization: `Bearer ${tokenFor(w)}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path} untuk ${w.name}: ${res.status} ${await res.text()}`);
  return res.json() as Promise<{ data: unknown; meta?: { total?: number } }>;
}

function connect(w: SimWorker): Socket {
  // auth berupa fungsi: setiap reconnect mendapat token baru.
  const socket = io(API, { auth: (cb) => cb({ token: tokenFor(w) }), transports: ['websocket'] });
  socket.on('connect_error', (error) => console.warn(`  socket ${w.name}: ${error.message}`));
  return socket;
}

async function restoreFromFile(): Promise<boolean> {
  const snapshot = readSnapshot(SNAPSHOT);
  if (!snapshot) return false;
  const result = await restoreSnapshot(prisma, snapshot);
  removeSnapshot(SNAPSHOT);
  console.log(`Snapshot ${snapshot.createdAt} dipulihkan (${snapshot.workers.length} pekerja):\n${describeRestore(result)}`);
  return true;
}

async function pulihkan() {
  if (!(await restoreFromFile())) console.log(`Tidak ada snapshot di ${SNAPSHOT}, tidak ada yang perlu dipulihkan.`);
  await prisma.$disconnect();
}

async function main() {
  if (readSnapshot(SNAPSHOT)) {
    throw new Error(
      `Snapshot dari sesi sebelumnya masih ada (${SNAPSHOT}), kemungkinan script dimatikan paksa.\n` +
        'Jalankan `npm run sim:online -- --pulihkan` dulu.',
    );
  }
  const workers = await pickWorkers();
  if (workers.length === 0) throw new Error('Tidak ada pekerja simulasi yang memenuhi syarat. Sudah menjalankan seed:simulasi?');

  const snapshot: OnlineSnapshot = {
    version: 1,
    database: new URL(process.env.DATABASE_URL ?? '').hostname,
    createdAt: new Date().toISOString(),
    workers: workers.map((w) => ({
      id: w.id, name: w.name, email: w.email, isAvailable: w.isAvailable,
      latitude: w.latitude, longitude: w.longitude, locationUpdatedAt: w.locationUpdatedAt,
      setLatitude: w.setLatitude, setLongitude: w.setLongitude,
    })),
  };
  writeSnapshot(SNAPSHOT, snapshot);
  console.log(`Snapshot ditulis: ${SNAPSHOT}`);

  const sockets: Socket[] = [];
  let timer: NodeJS.Timeout | undefined;
  let stopping = false;
  const stop = async (reason: string) => {
    if (stopping) {
      console.log('Sedang memulihkan, tunggu sebentar...');
      return;
    }
    stopping = true;
    console.log(`\nBerhenti (${reason}). Memulihkan toggle dan lokasi...`);
    if (timer) clearInterval(timer);
    for (const s of sockets) s.disconnect();
    let code = 0;
    try {
      await restoreFromFile();
    } catch (error) {
      code = 1;
      console.error(`Pemulihan gagal: ${error instanceof Error ? error.message : error}`);
      console.error('Snapshot tetap disimpan. Jalankan `npm run sim:online -- --pulihkan`.');
    }
    await prisma.$disconnect();
    process.exit(code);
  };
  // Ctrl+C di PowerShell ikut menghentikan pipeline (misalnya `| Tee-Object`), sehingga
  // pipa output bisa putus sebelum pemulihan selesai. Galat tulis tidak boleh menggagalkannya.
  for (const stream of [process.stdout, process.stderr]) stream.on('error', () => {});
  // SIGBREAK = Ctrl+Break, SIGHUP = jendela konsol ditutup (Windows memberi ~10 detik).
  for (const signal of ['SIGINT', 'SIGBREAK', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => void stop(signal));

  try {
    console.log(`Target ${API}, ${workers.length} pekerja:`);
    // Socket dulu, baru toggle: cron presence-sweep mematikan toggle pekerja yang belum pernah terlihat online.
    sockets.push(...workers.map(connect));
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    for (const w of workers) {
      await api(w, 'PATCH', '/workers/me/availability', { is_available: true, latitude: w.lat, longitude: w.lng });
      console.log(`  online  ${w.name}`);
    }
    const found = await api(workers[0]!, 'GET', '/listings?available_now=true');
    console.log(`Socket tersambung ${sockets.filter((s) => s.connected).length}/${sockets.length}. Jasa mode Sekarang: ${found.meta?.total ?? '?'}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    return stop('galat saat menyalakan');
  }

  if (SEKALI) return stop('--sekali');
  timer = setInterval(() => sockets.forEach((s) => s.connected && s.emit('worker:presence')), HEARTBEAT_MS);
  createInterface({ input: process.stdin }).on('line', (line) => {
    if (['q', 'berhenti', 'stop'].includes(line.trim().toLowerCase())) void stop('q');
  });
  console.log('Berjalan. Ctrl+C, atau ketik q lalu Enter, untuk berhenti.');
}

(PULIHKAN ? pulihkan() : main()).catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  await prisma.$disconnect();
  process.exit(1);
});
