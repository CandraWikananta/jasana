/**
 * Notifikasi in-app (sesi 10a, D178).
 *
 *   recordNotification menulis IN_APP dan EMAIL di transaksi pemicunya
 *   tabel event: T1, T12 (email saja), pendamping (in-app saja), akun (email saja)
 *   GET /notifications, PATCH /:id/read, PATCH /read-all hanya untuk IN_APP milik pemanggil
 *   pemeriksa notifikasi pesan belum dibaca untuk 10b
 *   peran penerima recipient_role (W9a, usulan D369)
 */

import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { prisma, type NotificationType } from '@jasana/database';
import { createApp } from '../src/app';
import { formatWita } from '../src/lib/wita';
import { recordNotification } from '../src/modules/notifications/email-outbox';
import { hasUnreadMessageNotification } from '../src/modules/notifications/notifications.service';
import { recipientRoleFor } from '../src/modules/orders/order-notify';
import { presence } from '../src/realtime/presence';
import { captureEmails, hasTestDatabase, registerUser, resetDatabase } from './helpers/integration';
import { RENON, acceptedScheduledOrder, auth, completedOrder, newUser, newWorld, paidScheduledOrder, type User, type World } from './helpers/orders';

const app = createApp();
const inApp = (userId: string, extra: object = {}) => prisma.notification.count({ where: { channel: 'IN_APP', userId, ...extra } });

describe.skipIf(!hasTestDatabase)('notifikasi in-app (10a)', () => {
  beforeEach(async () => {
    await resetDatabase();
    captureEmails();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('recordNotification', () => {
    const input = (userId: string) => ({
      userId, type: 'KYC' as NotificationType, title: 'Judul', body: 'Isi', referenceType: 'provider_profile', referenceId: randomUUID(),
      recipientRole: 'PROVIDER' as const,
    });

    it('menulis IN_APP dan EMAIL di transaksi yang sama, rollback menghapus keduanya', async () => {
      const user = await newUser();
      const out = await prisma.$transaction((tx) => recordNotification(tx, { ...input(user.id), email: { to: 'a@uji.test', subject: 's', text: 't' } }));
      expect(out).toHaveLength(2);
      expect(await inApp(user.id)).toBe(1);
      expect(await prisma.notification.count({ where: { channel: 'EMAIL', userId: user.id, emailStatus: 'PENDING', emailAttempts: 0 } })).toBe(1);

      await expect(
        prisma.$transaction(async (tx) => {
          await recordNotification(tx, { ...input(user.id), email: { to: 'a@uji.test', subject: 's', text: 't' } });
          throw new Error('event pemicu gagal');
        }),
      ).rejects.toThrow('event pemicu gagal');
      expect(await prisma.notification.count({ where: { userId: user.id } })).toBe(2);
    });

    it('inApp false hanya menulis EMAIL, tanpa email hanya menulis IN_APP', async () => {
      const user = await newUser();
      await prisma.$transaction((tx) => recordNotification(tx, { ...input(user.id), inApp: false, email: { to: 'a@uji.test', subject: 's', text: 't' } }));
      await prisma.$transaction((tx) => recordNotification(tx, input(user.id)));
      expect(await prisma.notification.groupBy({ by: ['channel'], where: { userId: user.id }, _count: true, orderBy: { channel: 'asc' } }))
        .toEqual([{ channel: 'IN_APP', _count: 1 }, { channel: 'EMAIL', _count: 1 }]);
    });

    it('CHECK menolak email_attempts pada baris IN_APP', async () => {
      const user = await newUser();
      await expect(
        prisma.notification.create({ data: { userId: user.id, type: 'SYSTEM', channel: 'IN_APP', title: 'x', emailAttempts: 1 } }),
      ).rejects.toThrow(/chk_notification_email_attempts/);
    });
  });

  describe('tabel event (D178)', () => {
    let w: World;
    beforeEach(async () => {
      w = await newWorld();
    });

    it('T1: IN_APP untuk client, pemilik, dan penanggung jawab, berdampingan dengan EMAIL', async () => {
      const { id } = await acceptedScheduledOrder(app, w);
      for (const user of [w.client, w.owner, w.w2]) {
        expect(await inApp(user.id, { referenceType: 'order', referenceId: id, title: { startsWith: 'Pesanan diterima' } })).toBe(1);
      }
      expect(await prisma.notification.count({ where: { channel: 'EMAIL', referenceId: id, title: { startsWith: 'Pesanan diterima' } } })).toBe(3);
    });

    it('sandbox 10a: waktu di isi notifikasi ditulis WITA yang mudah dibaca, bukan ISO UTC', async () => {
      const { id } = await acceptedScheduledOrder(app, w, { crew: [w.w3] });
      const order = await prisma.order.findUniqueOrThrow({ where: { id } });
      const body = async (userId: string, title: string) =>
        (await prisma.notification.findFirstOrThrow({ where: { channel: 'IN_APP', userId, referenceId: id, title: { startsWith: title } } })).body;
      expect(await body(w.owner.id, 'Pesanan baru masuk')).toContain(`Terima atau tolak sebelum ${formatWita(order.responseDeadlineAt!)}.`);
      expect(await body(w.client.id, 'Pesanan diterima')).toContain(`Selesaikan pembayaran sebelum ${formatWita(order.paymentDeadlineAt!)}.`);
      expect(await body(w.w3.id, 'Kamu ditambahkan sebagai pendamping')).toContain(`terjadwal ${formatWita(order.scheduledAt!)}.`);
      const all = await prisma.notification.findMany({ where: { referenceId: id }, select: { body: true } });
      for (const n of all) expect(n.body).not.toMatch(/d{4}-d{2}-d{2}T/);
    });

    it('T12 Pekerjaan dimulai: EMAIL ke client, tanpa IN_APP (opsi B)', async () => {
      const { id } = await paidScheduledOrder(app, w);
      const step = (action: string, body: object = {}) => request(app).post(`/api/v1/orders/${id}/${action}`).set(...auth(w.w2)).send(body).expect(200);
      await step('depart');
      await step('check-in', { latitude: RENON.lat, longitude: RENON.lng });
      await step('start');
      const started = { referenceId: id, title: { startsWith: 'Pekerjaan dimulai' } };
      expect(await prisma.notification.count({ where: { channel: 'EMAIL', userId: w.client.id, ...started } })).toBe(1);
      expect(await inApp(w.client.id, started)).toBe(0);
      // Pembanding: event sebelumnya tetap punya IN_APP.
      expect(await inApp(w.client.id, { referenceId: id, title: { startsWith: 'Pekerja tiba' } })).toBe(1);
    });

    it('pendamping: in-app saja, dan setCrew hanya memberi tahu pendamping yang baru masuk', async () => {
      const { id } = await acceptedScheduledOrder(app, w, { crew: [w.w3] });
      const crewNote = { referenceId: id, title: { startsWith: 'Kamu ditambahkan sebagai pendamping' } };
      expect(await inApp(w.w3.id, crewNote)).toBe(1);
      expect(await prisma.notification.count({ where: { channel: 'EMAIL', ...crewNote } })).toBe(0);

      const res = await request(app).put(`/api/v1/orders/${id}/crew`).set(...auth(w.owner)).send({ crew_worker_ids: [w.w3.workerId, w.owner.workerId] });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(await inApp(w.w3.id, crewNote)).toBe(1);
      expect(await inApp(w.owner.id, crewNote)).toBe(1);
    });
  });

  describe('peran penerima (usulan D369)', () => {
    let w: World;
    beforeEach(async () => {
      w = await newWorld();
      presence.reset();
    });

    const roleOf = async (userId: string, orderId: string, title: string) =>
      (await prisma.notification.findFirstOrThrow({ where: { channel: 'IN_APP', userId, referenceId: orderId, title: { startsWith: title } } })).recipientRole;

    it('recordNotification menulis peran ke IN_APP dan payload socket, baris EMAIL tetap null', async () => {
      const user = await newUser();
      const out = await prisma.$transaction((tx) =>
        recordNotification(tx, {
          userId: user.id, type: 'KYC', title: 'Judul', body: 'Isi', referenceType: 'provider_profile', referenceId: randomUUID(),
          recipientRole: 'PROVIDER', email: { to: 'a@uji.test', subject: 's', text: 't' },
        }),
      );
      // Payload notification:new memakai DTO yang sama dengan GET /notifications.
      expect(out.find((o) => 'dto' in o)).toMatchObject({ dto: { recipient_role: 'PROVIDER' } });
      expect(await prisma.notification.findFirstOrThrow({ where: { userId: user.id, channel: 'EMAIL' } })).toMatchObject({ recipientRole: null });
      const res = await request(app).get('/api/v1/notifications').set(...auth(user));
      expect(res.body.data[0]).toMatchObject({ recipient_role: 'PROVIDER' });
    });

    it('T1: client CLIENT, pemilik PROVIDER, penanggung jawab WORKER, pendamping WORKER', async () => {
      const { id } = await acceptedScheduledOrder(app, w, { crew: [w.w3] });
      expect(await roleOf(w.client.id, id, 'Pesanan diterima')).toBe('CLIENT');
      expect(await roleOf(w.owner.id, id, 'Pesanan diterima')).toBe('PROVIDER');
      expect(await roleOf(w.w2.id, id, 'Pesanan diterima')).toBe('WORKER');
      expect(await roleOf(w.owner.id, id, 'Pesanan baru masuk')).toBe('PROVIDER');
      expect(await roleOf(w.w3.id, id, 'Kamu ditambahkan sebagai pendamping')).toBe('WORKER');
    });

    it('pemilik yang juga penanggung jawab: satu baris, PROVIDER sebelum lapangan, WORKER saat PAID', async () => {
      const { id } = await paidScheduledOrder(app, w, { assigned: w.owner });
      const accepted = await prisma.notification.findMany({ where: { channel: 'IN_APP', userId: w.owner.id, referenceId: id, title: { startsWith: 'Pesanan diterima' } } });
      expect(accepted.map((n) => n.recipientRole)).toEqual(['PROVIDER']);
      // Status dibaca SESUDAH transisi T5 (effects menerima baris lama): aksi lapangan hanya di area pekerja (D328).
      expect(await roleOf(w.owner.id, id, 'Pembayaran berhasil')).toBe('WORKER');
      expect(await roleOf(w.client.id, id, 'Pembayaran berhasil')).toBe('CLIENT');
    });

    it('tawaran Sekarang: OFFERED_WORKER untuk semua penerima, termasuk pemilik-pekerja', async () => {
      for (const x of [w.owner, w.w2, w.w3]) presence.connect(x.workerId);
      const res = await request(app).post('/api/v1/orders').set(...auth(w.client)).send({
        listing_id: w.listingId, booking_mode: 'AVAILABLE_NOW', location_source: 'SAVED_ADDRESS', address_id: w.addressId,
        selected_options: { durasi_liputan: '2 Jam' },
      });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      const offers = await prisma.notification.findMany({
        where: { channel: 'IN_APP', referenceId: res.body.data.id, title: { startsWith: 'Tawaran pesanan Sekarang' } },
      });
      expect(offers).toHaveLength(3);
      expect(new Set(offers.map((n) => n.recipientRole))).toEqual(new Set(['OFFERED_WORKER']));
    });

    it('komplain dibuka: admin ADMIN, pihak lawan PROVIDER', async () => {
      const admin = await newUser({ admin: true });
      const { id } = await completedOrder(app, w);
      const opened = await request(app).post(`/api/v1/orders/${id}/disputes`).set(...auth(w.client))
        .send({ category: 'POOR_QUALITY', description: 'Hasil foto buram' });
      expect(opened.status, JSON.stringify(opened.body)).toBe(201);
      expect(await roleOf(admin.id, id, 'Komplain dibuka')).toBe('ADMIN');
      expect(await roleOf(w.owner.id, id, 'Komplain dibuka')).toBe('PROVIDER');
    });
  });

  describe('recipientRoleFor', () => {
    const p = { status: 'ACCEPTED' as const, clientId: 'c', ownerUserId: 'o', assigneeUserId: 'a' };
    const user = (id: string, role = 'CLIENT') => ({ id, role });

    it('urutan client, pemilik, penanggung jawab, admin, lalu cadangan', () => {
      expect(recipientRoleFor(user('c'), p, 'WORKER')).toBe('CLIENT');
      expect(recipientRoleFor(user('o'), p, 'WORKER')).toBe('PROVIDER');
      expect(recipientRoleFor(user('a'), p, 'WORKER')).toBe('WORKER');
      expect(recipientRoleFor(user('x', 'ADMIN'), p, 'WORKER')).toBe('ADMIN');
      expect(recipientRoleFor(user('x'), p, 'WORKER')).toBe('WORKER');
      expect(recipientRoleFor(user('x'), { ...p, assigneeUserId: null }, 'OFFERED_WORKER')).toBe('OFFERED_WORKER');
    });

    it('pemilik yang juga penanggung jawab: WORKER hanya di status lapangan', () => {
      const self = { ...p, assigneeUserId: 'o' };
      const field = ['PAID', 'ON_THE_WAY', 'ARRIVED', 'IN_PROGRESS', 'AWAITING_VERIFICATION'] as const;
      for (const status of field) expect(recipientRoleFor(user('o'), { ...self, status }, 'WORKER')).toBe('WORKER');
      for (const status of ['PENDING_ACCEPTANCE', 'ACCEPTED', 'COMPLETED', 'SETTLED', 'CANCELLED', 'DISPUTED', 'REFUNDED'] as const) {
        expect(recipientRoleFor(user('o'), { ...self, status }, 'WORKER')).toBe('PROVIDER');
      }
    });
  });

  it('email akun (register): EMAIL saja, tanpa IN_APP', async () => {
    const user = await registerUser(app);
    expect(await prisma.notification.count({ where: { userId: user.id, channel: 'EMAIL' } })).toBe(1);
    expect(await inApp(user.id)).toBe(0);
  });

  describe('endpoint', () => {
    let a: User;
    let b: User;
    const make = (userId: string, title: string, extra: object = {}) =>
      prisma.notification.create({ data: { userId, type: 'ORDER_STATUS', channel: 'IN_APP', title, body: 'isi', ...extra } });

    beforeEach(async () => {
      a = await newUser();
      b = await newUser();
      await make(a.id, 'satu', { createdAt: new Date(Date.now() - 3000) });
      await make(a.id, 'dua', { createdAt: new Date(Date.now() - 2000), isRead: true, readAt: new Date() });
      await make(a.id, 'tiga', { createdAt: new Date(Date.now() - 1000) });
      await make(b.id, 'milik b');
      await prisma.notification.create({ data: { userId: a.id, type: 'ACCOUNT', channel: 'EMAIL', title: 'email a', emailStatus: 'SENT' } });
    });

    const list = (user: User, query = '') => request(app).get(`/api/v1/notifications${query}`).set(...auth(user));

    it('GET hanya IN_APP milik pemanggil, terbaru dulu, dengan unread_count', async () => {
      const res = await list(a);
      expect(res.status).toBe(200);
      expect(res.body.data.map((n: { title: string }) => n.title)).toEqual(['tiga', 'dua', 'satu']);
      expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 3, unread_count: 2 });
      expect(res.body.data[0]).toMatchObject({ type: 'ORDER_STATUS', is_read: false, read_at: null, reference_type: null });
      expect(typeof res.body.data[0].id).toBe('string');
    });

    it('filter is_read dan paginasi, unread_count tidak terpengaruh filter', async () => {
      const unread = await list(a, '?is_read=false');
      expect(unread.body.data.map((n: { title: string }) => n.title)).toEqual(['tiga', 'satu']);
      expect(unread.body.meta).toMatchObject({ total: 2, unread_count: 2 });
      const read = await list(a, '?is_read=true');
      expect(read.body.data.map((n: { title: string }) => n.title)).toEqual(['dua']);
      expect(read.body.meta.unread_count).toBe(2);
      const page2 = await list(a, '?limit=2&page=2');
      expect(page2.body.data.map((n: { title: string }) => n.title)).toEqual(['satu']);
      expect((await list(a, '?is_read=ya')).status).toBe(422);
    });

    it('PATCH /:id/read: milik sendiri ditandai sekali, milik orang lain dan baris EMAIL 404', async () => {
      const mine = await prisma.notification.findFirstOrThrow({ where: { userId: a.id, title: 'satu' } });
      const first = await request(app).patch(`/api/v1/notifications/${mine.id}/read`).set(...auth(a));
      expect(first.status).toBe(200);
      expect(first.body.data).toMatchObject({ id: mine.id.toString(), is_read: true });
      const again = await request(app).patch(`/api/v1/notifications/${mine.id}/read`).set(...auth(a));
      expect(again.body.data.read_at).toBe(first.body.data.read_at);

      const others = await prisma.notification.findFirstOrThrow({ where: { userId: b.id } });
      const email = await prisma.notification.findFirstOrThrow({ where: { userId: a.id, channel: 'EMAIL' } });
      for (const id of [others.id, email.id, 999999999n]) {
        const res = await request(app).patch(`/api/v1/notifications/${id}/read`).set(...auth(a));
        expect(res.status).toBe(404);
        expect(res.body.error.code).toBe('NOT_FOUND');
      }
      expect((await prisma.notification.findUniqueOrThrow({ where: { id: others.id } })).isRead).toBe(false);
      expect((await request(app).patch('/api/v1/notifications/abc/read').set(...auth(a))).status).toBe(422);
    });

    it('PATCH /read-all hanya menyentuh IN_APP milik pemanggil', async () => {
      const res = await request(app).patch('/api/v1/notifications/read-all').set(...auth(a));
      expect(res.body.data).toEqual({ updated: 2 });
      expect((await list(a)).body.meta.unread_count).toBe(0);
      expect(await inApp(b.id, { isRead: false })).toBe(1);
      expect(await prisma.notification.count({ where: { channel: 'EMAIL', isRead: true } })).toBe(0);
    });

    it('tanpa token 401', async () => {
      expect((await request(app).get('/api/v1/notifications')).status).toBe(401);
    });
  });

  it('hasUnreadMessageNotification: hanya ORDER_MESSAGE IN_APP belum dibaca untuk order itu', async () => {
    const user = await newUser();
    const orderId = randomUUID();
    const check = (id = orderId, userId = user.id) => prisma.$transaction((tx) => hasUnreadMessageNotification(tx, userId, id));
    expect(await check()).toBe(false);

    await prisma.notification.create({ data: { userId: user.id, type: 'ORDER_STATUS', channel: 'IN_APP', title: 'status', referenceType: 'order', referenceId: orderId } });
    expect(await check()).toBe(false);

    const msg = await prisma.notification.create({
      data: { userId: user.id, type: 'ORDER_MESSAGE', channel: 'IN_APP', title: 'Pesan baru', referenceType: 'order', referenceId: orderId },
    });
    expect(await check()).toBe(true);
    expect(await check(randomUUID())).toBe(false);
    expect(await check(orderId, (await newUser()).id)).toBe(false);

    await prisma.notification.update({ where: { id: msg.id }, data: { isRead: true, readAt: new Date() } });
    expect(await check()).toBe(false);
  });
});
