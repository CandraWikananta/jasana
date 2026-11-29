/**
 * Pekerja simulasi online untuk demo dan asistensi (usulan D303, H92, H141).
 *
 *   npm run sim:online -- [--api http://localhost:3000] [--jumlah 8] [--sekali]
 *
 * Bertindak sebagai klien biasa terhadap server yang SUDAH berjalan: menyalakan
 * toggle lewat PATCH /workers/me/availability, membuka Socket.IO, dan mengirim
 * `worker:presence` tiap 2 menit. Server tidak diubah, jadi jalan dengan gateway
 * fake maupun xendit. Ctrl+C mengembalikan toggle ke nilai sebelum script menyala.
 *
 * Tanpa login: POST /auth/login dibatasi 10 kali per 15 menit per IP dan login
 * sukses ikut dihitung, sedangkan demo memakai localhost yang sama. Access token
 * ditandatangani langsung dengan JWT_SECRET dari `.env` (pola tests/helpers),
 * dibuat ulang setiap kali dipakai. Socket hanya memeriksa token saat handshake,
 * jadi koneksi yang sudah tersambung tidak putus saat token kedaluwarsa.
 *
 * Pengaman: menolak NODE_ENV=production (sim/env), hanya akun @sim.jasana.test,
 * dan basis data hanya dibaca.
 */

import './sim/env';
import { io, type Socket } from 'socket.io-client';
import { prisma } from '@jasana/database';
import { signAccessToken } from '../src/lib/jwt';
import { SIM_DOMAIN } from './sim/lib';

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const API = (flag('api') ?? `http://localhost:${process.env.PORT ?? 3000}`).replace(/\/$/, '');
const JUMLAH = Number(flag('jumlah') ?? 8);
const SEKALI = args.includes('--sekali');
const HEARTBEAT_MS = 2 * 60_000;

interface SimWorker {
  id: string;
  userId: string;
  name: string;
  role: 'CLIENT' | 'ADMIN';
  providerProfileId: string | null;
  lat: number;
  lng: number;
  /** Toggle sebelum script menyala, dikembalikan saat berhenti. */
  wasAvailable: boolean;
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
      id: true, userId: true, displayName: true, isOwner: true, isAvailable: true, currentLatitude: true, currentLongitude: true,
      user: { select: { role: true } },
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
      id: w.id, userId: w.userId, name: w.displayName, role: w.user.role,
      providerProfileId: w.isOwner ? w.providerProfile.id : null, lat: lat.toNumber(), lng: lng.toNumber(), wasAvailable: w.isAvailable,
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

async function main() {
  const workers = await pickWorkers();
  if (workers.length === 0) throw new Error('Tidak ada pekerja simulasi yang memenuhi syarat. Sudah menjalankan seed:simulasi?');
  console.log(`Target ${API}, ${workers.length} pekerja:`);
  // Socket dulu, baru toggle: cron presence-sweep mematikan toggle pekerja yang belum pernah terlihat online.
  const sockets = workers.map(connect);
  await new Promise((resolve) => setTimeout(resolve, 1_500));
  for (const w of workers) {
    await api(w, 'PATCH', '/workers/me/availability', { is_available: true, latitude: w.lat, longitude: w.lng });
    console.log(`  online  ${w.name}`);
  }
  const found = await api(workers[0]!, 'GET', '/listings?available_now=true');
  console.log(`Socket tersambung ${sockets.filter((s) => s.connected).length}/${sockets.length}. Jasa mode Sekarang: ${found.meta?.total ?? '?'}`);

  const stop = async () => {
    for (const s of sockets) s.disconnect();
    for (const w of workers.filter((x) => !x.wasAvailable)) {
      await api(w, 'PATCH', '/workers/me/availability', { is_available: false }).catch((e: Error) => console.warn(e.message));
    }
    await prisma.$disconnect();
    console.log('Toggle dikembalikan seperti semula, selesai.');
    process.exit(0);
  };
  if (SEKALI) return stop();
  const timer = setInterval(() => sockets.forEach((s) => s.connected && s.emit('worker:presence')), HEARTBEAT_MS);
  process.on('SIGINT', () => {
    clearInterval(timer);
    void stop();
  });
  console.log('Berjalan. Ctrl+C untuk berhenti.');
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  await prisma.$disconnect();
  process.exit(1);
});
