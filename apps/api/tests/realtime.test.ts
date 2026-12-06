/**
 * Socket.IO (PRD 7.2, D65, D99, usulan D109) lewat server HTTP sungguhan.
 *
 *   handshake tanpa token sah ditolak
 *   koneksi pekerja = online, jadi ikut ditawari Available Now
 *   pekerja hanya menerima event di room miliknya
 *   order:join hanya untuk peserta, dan pekerja lama keluar setelah D44
 *   order:location_update hanya dari penanggung jawab saat ON_THE_WAY (usulan D112)
 *   order:message sampai ke peserta di room, tidak ke pendamping atau pekerja lain (sesi 10b)
 */

import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { io as connect, type Socket } from 'socket.io-client';
import { createApp } from '../src/app';
import { presence } from '../src/realtime/presence';
import { attachRealtime, closeRealtime } from '../src/realtime/socket';
import { hasTestDatabase, resetDatabase } from './helpers/integration';
import { prisma } from '@jasana/database';
import { HOUR, RENON, auth, newUser, newWorld, paidScheduledOrder, type User, type World } from './helpers/orders';

describe.skipIf(!hasTestDatabase)('Socket.IO', () => {
  let server: HttpServer;
  let url: string;
  let w: World;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    server = createServer(createApp());
    attachRealtime(server);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await closeRealtime();
  });

  beforeEach(async () => {
    await resetDatabase();
    presence.reset();
    w = await newWorld();
  });

  afterEach(() => {
    sockets.splice(0).forEach((socket) => socket.disconnect());
  });

  function open(token?: string): Socket {
    const socket = connect(url, { auth: token ? { token } : {}, transports: ['websocket'], reconnection: false, forceNew: true });
    sockets.push(socket);
    return socket;
  }

  async function connected(user: User): Promise<Socket> {
    const socket = open(user.token);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    });
    return socket;
  }

  /** Mengumpulkan event sejak sekarang, supaya bisa dicek ada atau tidaknya. */
  function collect(socket: Socket, event: string) {
    const seen: Record<string, unknown>[] = [];
    socket.on(event, (payload: Record<string, unknown>) => seen.push(payload));
    return seen;
  }

  const settle = () => new Promise((resolve) => setTimeout(resolve, 300));

  const join = (socket: Socket, orderId: string) =>
    socket.emitWithAck('order:join', { order_id: orderId }) as Promise<{ ok: boolean; code?: string }>;

  const api = () => request(server);

  it('menolak koneksi tanpa token atau dengan token rusak', async () => {
    for (const token of [undefined, 'bukan-jwt']) {
      const socket = open(token);
      const error = await new Promise<Error>((resolve) => socket.once('connect_error', resolve));
      expect(error.message).toBe('UNAUTHORIZED');
    }
  });

  it('pekerja yang terhubung online dan hanya dia yang menerima tawarannya; pemilik lewat room provider', async () => {
    const w2 = await connected(w.w2);
    const w4 = await connected(w.w4); // online tapi tidak terpetakan, jadi tidak ditawari
    const owner = await connected(w.owner);
    const [w2Offers, w4Offers, ownerOffers] = [collect(w2, 'order:offer'), collect(w4, 'order:offer'), collect(owner, 'order:offer')];

    const res = await api().post('/api/v1/orders').set(...auth(w.client)).send({
      listing_id: w.listingId,
      booking_mode: 'AVAILABLE_NOW',
      location_source: 'SAVED_ADDRESS',
      address_id: w.addressId,
      selected_options: { durasi_liputan: '2 Jam' },
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    await settle();

    expect(w2Offers).toEqual([expect.objectContaining({ order_id: res.body.data.id, distance_meters: 500 })]);
    expect(w4Offers).toEqual([]);
    // Pemilik menerima dua: sebagai penerima (dia juga pekerja online) dan lewat room provider.
    expect(ownerOffers.map((offer) => offer.order_id)).toEqual([res.body.data.id, res.body.data.id]);

    // Klaim menutup kartu di layar penerima lain dan dashboard pemilik.
    const closed = collect(owner, 'order:offer_closed');
    await api().post(`/api/v1/orders/${res.body.data.id}/accept`).set(...auth(w.w2)).send({}).expect(200);
    await settle();
    expect(closed.length).toBeGreaterThan(0);
  });

  it('order Terjadwal baru sampai ke room provider sebagai order:created, tidak ke pekerja atau client (H186)', async () => {
    const owner = await connected(w.owner);
    const w2 = await connected(w.w2);
    const client = await connected(w.client);
    const [ownerSeen, w2Seen, clientSeen] = [collect(owner, 'order:created'), collect(w2, 'order:created'), collect(client, 'order:created')];
    const ownerOffers = collect(owner, 'order:offer');

    const res = await api().post('/api/v1/orders').set(...auth(w.client)).send({
      listing_id: w.listingId,
      booking_mode: 'SCHEDULED',
      scheduled_at: new Date(Date.now() + 24 * HOUR).toISOString(),
      location_source: 'SAVED_ADDRESS',
      address_id: w.addressId,
      selected_options: { durasi_liputan: '2 Jam' },
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    await settle();

    expect(ownerSeen).toEqual([
      expect.objectContaining({
        order_id: res.body.data.id,
        order_number: res.body.data.order_number,
        booking_mode: 'SCHEDULED',
        response_deadline_at: res.body.data.response_deadline_at,
      }),
    ]);
    expect(ownerSeen[0]).not.toHaveProperty('total_amount');
    expect(w2Seen).toEqual([]);
    expect(clientSeen).toEqual([]);
    expect(ownerOffers).toEqual([]);
  });

  it('order:join hanya untuk peserta, dan peserta menerima order:status_changed', async () => {
    const order = await api()
      .post('/api/v1/orders')
      .set(...auth(w.client))
      .send({
        listing_id: w.listingId,
        booking_mode: 'SCHEDULED',
        scheduled_at: new Date(Date.now() + 72 * HOUR).toISOString(),
        location_source: 'SAVED_ADDRESS',
        address_id: w.addressId,
        selected_options: { durasi_liputan: '2 Jam' },
      })
      .expect(201);
    const orderId = order.body.data.id as string;

    expect(await join(await connected(await newUser()), orderId)).toEqual({ ok: false, code: 'FORBIDDEN_ACTOR' });
    const client = await connected(w.client);
    expect(await join(client, orderId)).toEqual({ ok: true });

    const changes = collect(client, 'order:status_changed');
    await api().post(`/api/v1/orders/${orderId}/accept`).set(...auth(w.owner)).send({ assigned_worker_id: w.w2.workerId }).expect(200);
    await settle();
    expect(changes).toEqual([expect.objectContaining({ order_id: orderId, from_status: 'PENDING_ACCEPTANCE', to_status: 'ACCEPTED', actor: 'PROVIDER' })]);
  });

  it('setelah penanggung jawab diganti, pekerja lama tidak lagi menerima order:status_changed (D44, usulan D109)', async () => {
    const created = await api()
      .post('/api/v1/orders')
      .set(...auth(w.client))
      .send({
        listing_id: w.listingId,
        booking_mode: 'SCHEDULED',
        scheduled_at: new Date(Date.now() + 72 * HOUR).toISOString(),
        location_source: 'SAVED_ADDRESS',
        address_id: w.addressId,
        selected_options: { durasi_liputan: '2 Jam' },
      })
      .expect(201);
    const orderId = created.body.data.id as string;
    await api().post(`/api/v1/orders/${orderId}/accept`).set(...auth(w.owner)).send({ assigned_worker_id: w.w2.workerId }).expect(200);

    const oldWorker = await connected(w.w2);
    expect(await join(oldWorker, orderId)).toEqual({ ok: true });
    const assignment = collect(oldWorker, 'order:assignment_changed');
    const changes = collect(oldWorker, 'order:status_changed');

    await api().patch(`/api/v1/orders/${orderId}/assignment`).set(...auth(w.owner)).send({ assigned_worker_id: w.w3.workerId }).expect(200);
    await settle();
    expect(assignment).toEqual([expect.objectContaining({ order_id: orderId })]);

    await api().post(`/api/v1/dev/orders/${orderId}/simulate-payment`).set(...auth(w.client)).expect(200);
    await settle();
    expect(changes).toEqual([]);
  });

  it('sesi 10b: order:message sampai ke client dan pemilik di room, pendamping dan pekerja lain tidak bisa masuk room', async () => {
    const { id } = await paidScheduledOrder(server, w, { assigned: w.w2, crew: [w.w3] });
    const [client, owner, crew, coworker] = [await connected(w.client), await connected(w.owner), await connected(w.w3), await connected(w.w4)];
    expect(await join(client, id)).toEqual({ ok: true });
    expect(await join(owner, id)).toEqual({ ok: true });
    expect(await join(crew, id)).toEqual({ ok: false, code: 'FORBIDDEN_ACTOR' });
    expect(await join(coworker, id)).toEqual({ ok: false, code: 'FORBIDDEN_ACTOR' });
    const [toClient, toOwner, toCrew, toCoworker] = [client, owner, crew, coworker].map((socket) => collect(socket, 'order:message'));

    const sent = await api().post(`/api/v1/orders/${id}/messages`).set(...auth(w.w2)).send({ content: 'saya sudah di gerbang' }).expect(201);
    await settle();
    expect(toClient).toEqual([sent.body.data]);
    expect(toOwner).toEqual([sent.body.data]);
    expect(toCrew).toEqual([]);
    expect(toCoworker).toEqual([]);
  });

  it('order:location_update hanya diteruskan dari penanggung jawab saat ON_THE_WAY, tanpa menulis basis data (usulan D112)', async () => {
    const { id } = await paidScheduledOrder(server, w, { assigned: w.w2, crew: [w.w3] });
    const client = await connected(w.client);
    expect(await join(client, id)).toEqual({ ok: true });
    const seen = collect(client, 'order:location_update');
    const [assignee, crew, coworker] = [await connected(w.w2), await connected(w.w3), await connected(w.w4)];
    const send = (socket: Socket, lat: number) =>
      socket.emitWithAck('order:location_update', { order_id: id, latitude: lat, longitude: RENON.lng }) as Promise<{ ok: boolean }>;

    // Masih PAID: belum berangkat.
    expect(await send(assignee, -8.7)).toEqual({ ok: false, code: 'FORBIDDEN_ACTOR' });
    await api().post(`/api/v1/orders/${id}/depart`).set(...auth(w.w2)).expect(200);
    expect(await send(crew, -8.71)).toEqual({ ok: false, code: 'FORBIDDEN_ACTOR' });
    expect(await send(coworker, -8.72)).toEqual({ ok: false, code: 'FORBIDDEN_ACTOR' });
    expect(await send(assignee, -8.68)).toEqual({ ok: true });
    await settle();

    expect(seen).toEqual([expect.objectContaining({ order_id: id, latitude: -8.68, longitude: RENON.lng })]);
    const worker = await prisma.providerWorker.findUniqueOrThrow({ where: { id: w.w2.workerId } });
    expect(worker.currentLatitude!.toNumber()).not.toBe(-8.68);
  });

  // Usulan D378 (H196): bucket per socket, rata-rata 1/detik dengan ledakan 3,
  // diperiksa SEBELUM kueri basis data.
  it('order:location_update dibatasi per socket sebelum kueri basis data', async () => {
    const { id } = await paidScheduledOrder(server, w, { assigned: w.w2 });
    await api().post(`/api/v1/orders/${id}/depart`).set(...auth(w.w2)).expect(200);
    const client = await connected(w.client);
    expect(await join(client, id)).toEqual({ ok: true });
    const seen = collect(client, 'order:location_update');
    const send = (socket: Socket, lat: number) =>
      socket.emitWithAck('order:location_update', { order_id: id, latitude: lat, longitude: RENON.lng }) as Promise<{ ok: boolean; code?: string }>;

    const assignee = await connected(w.w2);
    const results = [];
    for (let i = 0; i < 6; i += 1) results.push(await send(assignee, -8.68 - i / 1000));
    expect(results.slice(0, 3)).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(results.slice(3)).toEqual(Array(3).fill({ ok: false, code: 'RATE_LIMIT_EXCEEDED' }));

    // Pekerja lain yang membanjiri: event ke-4 dibuang throttle, bukan ditolak
    // pemeriksaan basis data. Bukti throttle berjalan sebelum kueri.
    const coworker = await connected(w.w4);
    for (let i = 0; i < 3; i += 1) expect(await send(coworker, -8.7)).toEqual({ ok: false, code: 'FORBIDDEN_ACTOR' });
    expect(await send(coworker, -8.7)).toEqual({ ok: false, code: 'RATE_LIMIT_EXCEEDED' });

    // Socket kedua milik penanggung jawab yang sama punya bucket sendiri (H245).
    const secondTab = await connected(w.w2);
    expect(await send(secondTab, -8.69)).toEqual({ ok: true });
    await settle();
    expect(seen).toHaveLength(4);
  });

  it('notification:new sampai ke room user penerima setelah commit, tidak ke pengguna lain (D178)', async () => {
    const owner = await connected(w.owner);
    const outsider = await connected(w.w4);
    const [ownerSeen, outsiderSeen] = [collect(owner, 'notification:new'), collect(outsider, 'notification:new')];

    const res = await api().post('/api/v1/orders').set(...auth(w.client)).send({
      listing_id: w.listingId,
      booking_mode: 'SCHEDULED',
      scheduled_at: new Date(Date.now() + 2 * HOUR).toISOString(),
      location_source: 'SAVED_ADDRESS',
      address_id: w.addressId,
      selected_options: { durasi_liputan: '2 Jam' },
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    await settle();

    const row = await prisma.notification.findFirstOrThrow({ where: { userId: w.owner.id, channel: 'IN_APP' } });
    expect(ownerSeen).toEqual([
      { id: row.id.toString(), type: 'ORDER_STATUS', title: expect.stringMatching(/^Pesanan baru masuk/), body: row.body, reference_type: 'order', reference_id: res.body.data.id, recipient_role: 'PROVIDER', is_read: false, read_at: null, created_at: row.createdAt.toISOString() },
    ]);
    expect(outsiderSeen).toEqual([]);
  });
});
