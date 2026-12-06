/**
 * Pembuatan dan pembacaan order (PRD 4.3, 4.4 POST /orders).
 *
 * Aturan yang dijaga di sini:
 *   jebakan 4   nominal dihitung ulang dari `listing_option_prices`
 *   D10, D73    snapshot judul, atribut SPEC, opsi beserta delta, durasi
 *   D100, H93   durasi dari opsi berdurasi, selain itu dari kolom listing
 *   D106        (usulan) tolak pesan usaha sendiri, batas respons sebelum
 *               jadwal dikurangi jendela bayar, dan radius layanan
 */

import { randomBytes } from 'node:crypto';
import { Prisma, prisma } from '@jasana/database';
import { AppError, Errors } from '../../lib/errors';
import { haversineKm } from '../../lib/haversine';
import { pageMeta, skipTake, type Paginated } from '../../lib/pagination';
import { formatWita, witaDateKey } from '../../lib/wita';
import { actorFrom, resolveProvider, resolveWorker, type OrderAccess } from '../access/access.service';
import { toDefinition } from '../catalog/catalog.mapper';
import { PUBLIC_WHERE, taxonomyActive } from '../listings/listings.service';
import { dispatchNotifications } from '../notifications/email-outbox';
import { currentOnlineWorkerIds } from '../../realtime/presence';
import { emit } from '../../realtime/socket';
import { findBusyWorkers } from './order-schedule';
import { getNumberSetting } from '../settings/settings.service';
import { notifyUsers } from './order-notify';
import { orderAmounts, priceOptions } from './order-pricing';
import { withOrderTransaction } from './order-transition.service';
import { ORDER_INCLUDE, redactForCrew, toHistoryDto, toOrderDto, type OrderDto, type OrderDtoSettings } from './orders.mapper';
import { notAvailable } from './not-available';
import type { CreateOrderBody, ListOrdersQuery } from './orders.schema';

const HOUR = 3_600_000;
const MINUTE = 60_000;

/** Order baru belum punya id, jadi tidak ada order yang dikecualikan dari pemeriksaan bentrok. */
const NO_ORDER = '00000000-0000-0000-0000-000000000000';

/**
 * ORD-20261107-9F2A0C1B, tanggalnya hari kalender WITA (D154). Acak, bukan urutan harian: urutan butuh kunci atau sequence.
 * shortcut: tabrakan dibalas 500 oleh unique index, upgrade ke retry atau sequence kalau order per hari ribuan.
 */
export function newOrderNumber(now: Date): string {
  return `ORD-${witaDateKey(now)}-${randomBytes(4).toString('hex').toUpperCase()}`;
}

async function serviceLocation(userId: string, body: CreateOrderBody) {
  if (body.location_source !== 'SAVED_ADDRESS') {
    return { address: body.service_address!, lat: body.service_latitude!, lng: body.service_longitude! };
  }
  const address = await prisma.userAddress.findFirst({ where: { id: body.address_id!, userId } });
  if (!address) throw Errors.notFound('Alamat tidak ditemukan');
  return { address: fullAddress(address), lat: address.latitude.toNumber(), lng: address.longitude.toNumber() };
}

/**
 * H150, usulan D302: snapshot memuat kecamatan, kota, dan kode pos, disusun ke
 * kolom `service_address` yang sudah ada. Segmen yang sudah tertulis di baris
 * alamat tidak diulang.
 */
export function fullAddress(a: { addressLine: string; district: string | null; city: string | null; postalCode: string | null }): string {
  // Dibandingkan per segmen koma, bukan substring: "Denpasar" tidak boleh hilang hanya karena ada "Denpasar Selatan".
  const seen = new Set(a.addressLine.split(',').map((s) => s.trim().toLowerCase()));
  const parts = [a.addressLine.trim()];
  for (const part of [a.district, a.city, a.postalCode]) {
    const value = part?.trim();
    if (value && !seen.has(value.toLowerCase())) {
      parts.push(value);
      seen.add(value.toLowerCase());
    }
  }
  return parts.join(', ');
}

/** Pekerja calon penerima tawaran beserta jaraknya ke client. */
export interface OfferRecipient {
  id: string;
  userId: string;
  km: number;
}

/**
 * Penerima tawaran Available Now (D55, D102): pekerja usaha itu yang ACTIVE,
 * bersedia ditugaskan, toggle menyala, online (D65, D99), terpetakan ke listing,
 * berada di dalam `service_radius_km` dari client (usulan D107), dan tidak sibuk
 * sebagai penanggung jawab maupun pendamping: in-flight, atau bentrok dengan
 * order Scheduled ACCEPTED/PAID (H28, H45, usulan D108). Terdekat lebih dulu.
 */
export async function pickOfferRecipients(
  tx: Prisma.TransactionClient,
  listing: { id: string; providerProfileId: string; radiusKm: number | null },
  location: { lat: number; lng: number },
  minutes: number,
  limit: number,
): Promise<OfferRecipient[]> {
  const online = await currentOnlineWorkerIds();
  if (online.length === 0 || listing.radiusKm === null) return [];
  const radiusKm = listing.radiusKm;
  const workers = await tx.providerWorker.findMany({
    where: {
      id: { in: online },
      providerProfileId: listing.providerProfileId,
      membershipStatus: 'ACTIVE',
      acceptsAssignments: true,
      isAvailable: true,
      currentLatitude: { not: null },
      currentLongitude: { not: null },
      listings: { some: { listingId: listing.id } },
    },
    select: { id: true, userId: true, currentLatitude: true, currentLongitude: true },
  });
  const near = workers
    .map((w) => ({
      id: w.id,
      userId: w.userId,
      km: haversineKm(location.lat, location.lng, w.currentLatitude!.toNumber(), w.currentLongitude!.toNumber()),
    }))
    .filter((w) => w.km <= radiusKm)
    .sort((a, b) => a.km - b.km);
  const busy = await findBusyWorkers(tx, near.map((w) => w.id), { start: new Date(), minutes, excludeOrderId: NO_ORDER });
  return near.filter((w) => !busy.inflight.has(w.id) && !busy.conflicts.has(w.id)).slice(0, limit);
}

export async function createOrder(userId: string, body: CreateOrderBody): Promise<OrderDto> {
  const listing = await prisma.listing.findFirst({
    where: { id: body.listing_id, ...PUBLIC_WHERE },
    include: {
      providerProfile: { select: { userId: true, baseLatitude: true, baseLongitude: true, serviceRadiusKm: true } },
      subcategory: { select: { attributes: true, isActive: true, category: { select: { isActive: true } } } },
      optionPrices: { select: { attributeKey: true, optionValue: true, priceDelta: true, isOffered: true } },
    },
  });
  if (!listing) throw Errors.notFound('Jasa tidak ditemukan');
  // H223 (W4b): syarat yang sama dengan detail publik (ACTIVE_TAXONOMY_WHERE), dijawab 409 seperti sebab
  // "tidak tersedia" lain (D278, H164), karena jasanya masih ada dan bisa aktif lagi.
  if (!taxonomyActive(listing.subcategory)) throw notAvailable('Jenis jasa ini sedang dinonaktifkan admin', 'TAXONOMY_INACTIVE');

  // D106 no. 1: pemilik dan pekerja usaha itu tidak memesan jasa usahanya sendiri.
  const insider = await prisma.providerWorker.findFirst({
    where: { userId, providerProfileId: listing.providerProfileId, membershipStatus: 'ACTIVE' },
    select: { id: true },
  });
  if (insider) throw new AppError('FORBIDDEN_ACTOR', 'Tidak bisa memesan jasa usaha tempatmu terdaftar');

  const scheduled = body.booking_mode === 'SCHEDULED';
  if (scheduled ? !listing.supportsScheduled : !listing.supportsAvailableNow) {
    throw notAvailable(
      scheduled ? 'Jasa ini tidak menerima pesanan Terjadwal' : 'Jasa ini tidak menerima pesanan Sekarang',
      'MODE_NOT_SUPPORTED',
    );
  }

  const location = await serviceLocation(userId, body);
  const { baseLatitude, baseLongitude, serviceRadiusKm } = listing.providerProfile;
  // D106 no. 4: Scheduled diukur dari basis usaha. Available Now diukur dari pekerja (usulan D107).
  if (
    scheduled &&
    (!baseLatitude || !baseLongitude || !serviceRadiusKm ||
      haversineKm(location.lat, location.lng, baseLatitude.toNumber(), baseLongitude.toNumber()) > serviceRadiusKm.toNumber())
  ) {
    throw notAvailable('Lokasi layanan di luar jangkauan penyedia ini', 'OUT_OF_RADIUS');
  }

  const [approvalHours, paymentWindow, feePercentage, availableNowMinutes, offerLimit] = await Promise.all([
    getNumberSetting('scheduled_approval_hours'),
    getNumberSetting('payment_window_minutes'),
    getNumberSetting('platform_fee_percentage'),
    getNumberSetting('available_now_response_minutes'),
    getNumberSetting('available_now_offer_limit'),
  ]);
  const now = new Date();
  let scheduledAt: Date | null = null;
  let responseDeadlineAt: Date;
  if (scheduled) {
    // D106 no. 2: diterima dan dibayar sebelum jadwalnya tiba.
    scheduledAt = new Date(body.scheduled_at!);
    const latestResponse = new Date(scheduledAt.getTime() - paymentWindow * MINUTE);
    if (latestResponse <= now) {
      throw Errors.validation([
        { path: 'scheduled_at', message: `scheduled_at minimal ${paymentWindow} menit dari sekarang supaya sempat dibayar` },
      ]);
    }
    responseDeadlineAt = new Date(Math.min(now.getTime() + approvalHours * HOUR, latestResponse.getTime()));
  } else {
    responseDeadlineAt = new Date(now.getTime() + availableNowMinutes * MINUTE);
  }

  const defs = listing.subcategory.attributes.map((row) => ({ ...toDefinition(row), label: row.label }));
  const priced = priceOptions(defs, listing.optionPrices, body.selected_options);
  const durationMinutes = priced.optionDurationMinutes ?? listing.estimatedDurationMinutes;
  if (!durationMinutes) throw notAvailable('Jasa belum punya durasi pekerjaan', 'NO_DURATION');
  const amounts = orderAmounts(listing.price, priced.optionsAmount, feePercentage);

  const orderId = await withOrderTransaction(async (tx, afterCommit) => {
    const recipients = scheduled
      ? []
      : await pickOfferRecipients(
          tx,
          { id: listing.id, providerProfileId: listing.providerProfileId, radiusKm: serviceRadiusKm?.toNumber() ?? null },
          location,
          durationMinutes,
          offerLimit,
        );
    if (!scheduled && recipients.length === 0) throw notAvailable('Tidak ada pekerja yang bisa datang sekarang', 'NO_WORKER_AVAILABLE');

    const order = await tx.order.create({
      data: {
        orderNumber: newOrderNumber(now),
        clientId: userId,
        providerProfileId: listing.providerProfileId,
        listingId: listing.id,
        bookingMode: body.booking_mode,
        scheduledAt,
        serviceAddress: location.address,
        serviceLatitude: location.lat,
        serviceLongitude: location.lng,
        serviceNotes: body.service_notes ?? null,
        locationSource: body.location_source,
        locationAccuracyM: body.location_accuracy_m ?? null,
        snapshotListingTitle: listing.title,
        snapshotAttributes: listing.attributes ?? Prisma.JsonNull,
        snapshotSelectedOptions: priced.lines as unknown as Prisma.InputJsonValue,
        snapshotDurationMinutes: durationMinutes,
        ...amounts,
        responseDeadlineAt,
      },
    });
    await tx.orderStatusHistory.create({
      data: { orderId: order.id, toStatus: 'PENDING_ACCEPTANCE', actor: 'CLIENT', changedByUserId: userId },
    });

    if (scheduled) {
      const emails = await notifyUsers(tx, [listing.providerProfile.userId], order, 'Pesanan baru masuk',
        `Ada pesanan Terjadwal baru untuk "${listing.title}". Terima atau tolak sebelum ${formatWita(responseDeadlineAt)}.`);
      // H186: dashboard usaha ikut diperbarui realtime, pola order:offer ke room provider. Ringkasan saja,
      // klien tetap mengambil ulang daftar lewat REST (Socket.IO hanya pemicu).
      afterCommit(() =>
        emit(`provider:${listing.providerProfileId}`, 'order:created', {
          order_id: order.id,
          order_number: order.orderNumber,
          listing_title: listing.title,
          booking_mode: order.bookingMode,
          scheduled_at: scheduledAt!.toISOString(),
          response_deadline_at: responseDeadlineAt.toISOString(),
        }),
      );
      afterCommit(() => void dispatchNotifications(emails));
      return order.id;
    }

    // D102: daftar penerima di transaksi yang sama dengan order.
    await tx.orderOffer.createMany({
      data: recipients.map((w) => ({ orderId: order.id, workerId: w.id, distanceMeters: Math.round(w.km * 1000) })),
    });
    // D59: Socket.IO kanal utama, email pelengkap.
    const emails = await notifyUsers(tx, recipients.map((w) => w.userId), order, 'Tawaran pesanan Sekarang',
      `Ada pesanan Sekarang untuk "${listing.title}". Ambil sebelum ${formatWita(responseDeadlineAt)}.`, 'ORDER_STATUS',
      // Usulan D369: dipaksa, termasuk pemilik-pekerja yang ditawari, karena tawaran diambil dari beranda pekerja.
      { role: 'OFFERED_WORKER' });
    const summary = {
      order_id: order.id,
      order_number: order.orderNumber,
      listing_title: listing.title,
      service_address: location.address,
      total_amount: amounts.totalAmount.toNumber(),
      response_deadline_at: responseDeadlineAt.toISOString(),
    };
    afterCommit(() => {
      for (const w of recipients) emit(`user:${w.userId}`, 'order:offer', { ...summary, distance_meters: Math.round(w.km * 1000) });
      emit(`provider:${listing.providerProfileId}`, 'order:offer', { ...summary, recipient_count: recipients.length });
    });
    afterCommit(() => void dispatchNotifications(emails));
    return order.id;
  });

  return getOrder(orderId);
}

/** Dua findUnique setting di tick yang sama digabung Prisma menjadi satu kueri IN. */
async function orderDtoSettings(): Promise<OrderDtoSettings> {
  const [reviewWindowDays, verificationMaxAttempts] = await Promise.all([
    getNumberSetting('review_window_days'),
    getNumberSetting('verification_max_attempts'),
  ]);
  return { reviewWindowDays, verificationMaxAttempts };
}

export async function getOrder(orderId: string, crewOnly = false): Promise<OrderDto> {
  const [row, settings] = await Promise.all([
    prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: ORDER_INCLUDE }),
    orderDtoSettings(),
  ]);
  const dto = toOrderDto(row, settings);
  return crewOnly ? redactForCrew(dto) : dto;
}

/** H132, usulan D301: daftar penerima tawaran Available Now untuk dialog Terima pemilik (D70). */
export async function listOffers(access: OrderAccess) {
  actorFrom(access, ['PROVIDER']);
  const offers = await prisma.orderOffer.findMany({
    where: { orderId: access.orderId },
    select: { workerId: true, distanceMeters: true, offeredAt: true, declinedAt: true, slaMissedAt: true, worker: { select: { displayName: true } } },
    orderBy: [{ distanceMeters: 'asc' }, { offeredAt: 'asc' }],
  });
  return offers.map((o) => ({
    worker_id: o.workerId,
    name: o.worker.displayName,
    distance_meters: o.distanceMeters,
    status: o.declinedAt ? ('DECLINED' as const) : o.slaMissedAt ? ('SLA_MISSED' as const) : ('OFFERED' as const),
    offered_at: o.offeredAt.toISOString(),
    declined_at: o.declinedAt?.toISOString() ?? null,
    sla_missed_at: o.slaMissedAt?.toISOString() ?? null,
  }));
}

/** GET /orders sesuai peran. Pekerja melihat order sebagai penanggung jawab ATAU pendamping (PRD 5.2). */
export async function listOrders(userId: string, query: ListOrdersQuery): Promise<Paginated<OrderDto>> {
  let where: Prisma.OrderWhereInput;
  let crewOnly = (_row: { assignedWorkerId: string | null; crew: { worker: { id: string } }[] }) => false;
  if (query.as === 'provider') {
    where = { providerProfileId: (await resolveProvider(userId)).id };
  } else if (query.as === 'worker') {
    const worker = await resolveWorker(userId);
    // Semua baris di sini milik usaha pekerja itu, jadi pemilik cukup dikenali dari isOwner.
    crewOnly = (row) => !worker.isOwner && row.assignedWorkerId !== worker.id && row.crew.some((c) => c.worker.id === worker.id);
    where = {
      OR: [
        { assignedWorkerId: worker.id },
        { crew: { some: { workerId: worker.id } } },
        // Tawaran Available Now yang masih terbuka untuknya (PRD 4.3 /workers/me/orders).
        { status: 'PENDING_ACCEPTANCE', offers: { some: { workerId: worker.id, declinedAt: null } } },
      ],
    };
  } else {
    where = { clientId: userId };
  }
  if (query.status) where = { AND: [where, { status: { in: query.status } }] };

  const [[rows, total], settings] = await Promise.all([
    prisma.$transaction([
      prisma.order.findMany({ where, include: ORDER_INCLUDE, orderBy: { createdAt: 'desc' }, ...skipTake(query) }),
      prisma.order.count({ where }),
    ]),
    orderDtoSettings(),
  ]);
  const items = rows.map((row) => {
    const dto = toOrderDto(row, settings);
    return crewOnly(row) ? redactForCrew(dto) : dto;
  });
  return { items, meta: pageMeta(query, total) };
}

export async function getOrderHistory(orderId: string) {
  const rows = await prisma.orderStatusHistory.findMany({ where: { orderId }, orderBy: { id: 'asc' } });
  return rows.map(toHistoryDto);
}
