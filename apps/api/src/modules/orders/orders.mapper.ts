/**
 * Bentuk JSON order. Uang integer rupiah, waktu ISO 8601 UTC (PRD 4.1).
 * `verification_code_encrypted` tidak pernah ikut (D60).
 */

import type { OrderStatusHistory, Prisma } from '@jasana/database';
import type { PricedLine } from './order-pricing';

/** State Machine 7: Scheduled boleh berangkat 60 menit sebelum jadwal. Dipakai guard T11 dan `depart_available_at` (H131). */
export const DEPART_EARLY_MINUTES = 60;

export const PAYMENT_SELECT = { status: true, amount: true, invoiceUrl: true, expiresAt: true, paidAt: true } as const satisfies Prisma.PaymentSelect;

export const ORDER_INCLUDE = {
  providerProfile: { select: { id: true, businessName: true, providerType: true } },
  // H187: nama pelanggan untuk sisi usaha (pemilik, penanggung jawab, pendamping). Nama saja, tanpa kontak.
  client: { select: { fullName: true } },
  crew: { select: { worker: { select: { id: true, displayName: true } } }, orderBy: { createdAt: 'asc' } },
  payments: { select: PAYMENT_SELECT, orderBy: { createdAt: 'desc' }, take: 1 },
  dispute: { select: { id: true, status: true } },
  // Usulan D293: ulasan milik order ikut, supaya client bisa membaca ulasannya dan balasan penyedia setelah reload.
  review: { select: { id: true, rating: true, comment: true, providerReply: true, providerRepliedAt: true, createdAt: true, isVisible: true } },
  refunds: { select: { amount: true, status: true, initiatedBy: true }, orderBy: { createdAt: 'desc' } },
} as const satisfies Prisma.OrderInclude;

export type OrderRow = Prisma.OrderGetPayload<{ include: typeof ORDER_INCLUDE }>;

const iso = (date: Date | null) => date?.toISOString() ?? null;
const rupiah = (value: Prisma.Decimal) => value.toNumber();
const shift = (date: Date | null, ms: number) => (date ? new Date(date.getTime() + ms).toISOString() : null);
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export function toPaymentDto(payment: Prisma.PaymentGetPayload<{ select: typeof PAYMENT_SELECT }>) {
  return {
    status: payment.status,
    amount: rupiah(payment.amount),
    invoice_url: payment.invoiceUrl,
    expires_at: iso(payment.expiresAt),
    paid_at: iso(payment.paidAt),
  };
}

/** Nilai platform_settings yang dibutuhkan DTO, dibaca sekali per request oleh pemanggil (H131). */
export interface OrderDtoSettings {
  reviewWindowDays: number;
  verificationMaxAttempts: number;
}

/**
 * Sisa percobaan kode verifikasi (usulan D385, H194), hanya saat AWAITING_VERIFICATION.
 * Rumusnya sama dengan verifyCode: selama terkunci 0, setelah kunci lewat hitungan
 * mulai dari nol lagi (D110).
 */
function verificationAttemptsLeft(row: OrderRow, maxAttempts: number, now: Date): number | null {
  if (row.status !== 'AWAITING_VERIFICATION') return null;
  if (row.verificationAttempts < maxAttempts) return maxAttempts - row.verificationAttempts;
  return row.verificationLockedUntil && row.verificationLockedUntil > now ? 0 : maxAttempts;
}

export function toOrderDto(row: OrderRow, { reviewWindowDays, verificationMaxAttempts }: OrderDtoSettings) {
  const payment = row.payments[0];
  // initiated_by null hanya refund pembayaran telat D119 (usulan D141), sisanya pembatalan atau putusan komplain.
  const refund = row.refunds.find((r) => r.initiatedBy !== null);
  const lateRefund = row.refunds.find((r) => r.initiatedBy === null);
  return {
    id: row.id,
    order_number: row.orderNumber,
    status: row.status,
    booking_mode: row.bookingMode,
    scheduled_at: iso(row.scheduledAt),
    // Null untuk AVAILABLE_NOW: tidak ada batas berangkat (State Machine 7).
    depart_available_at: shift(row.scheduledAt, -DEPART_EARLY_MINUTES * MINUTE_MS),
    client_id: row.clientId,
    client_name: row.client.fullName,
    provider: { id: row.providerProfile.id, business_name: row.providerProfile.businessName, provider_type: row.providerProfile.providerType },
    listing: { id: row.listingId, title: row.snapshotListingTitle },
    assigned_worker: row.assignedWorkerId ? { id: row.assignedWorkerId, name: row.snapshotAssigneeName } : null,
    crew: row.crew.map(({ worker }) => ({ id: worker.id, display_name: worker.displayName })),
    service: {
      address: row.serviceAddress,
      latitude: row.serviceLatitude.toNumber(),
      longitude: row.serviceLongitude.toNumber(),
      notes: row.serviceNotes,
      location_source: row.locationSource,
      location_accuracy_m: row.locationAccuracyM?.toNumber() ?? null,
    },
    duration_minutes: row.snapshotDurationMinutes,
    attributes: row.snapshotAttributes ?? {},
    price: {
      listing_base_amount: rupiah(row.listingBaseAmount),
      options: (row.snapshotSelectedOptions as unknown as PricedLine[] | null) ?? [],
      options_amount: rupiah(row.optionsAmount),
      total_amount: rupiah(row.totalAmount),
      platform_fee: rupiah(row.platformFee),
      provider_earning: rupiah(row.providerEarning),
    },
    response_deadline_at: iso(row.responseDeadlineAt),
    payment_deadline_at: iso(row.paymentDeadlineAt),
    payment: payment ? toPaymentDto(payment) : null,
    accepted_at: iso(row.acceptedAt),
    paid_at: iso(row.paidAt),
    started_at: iso(row.startedAt),
    completed_at: iso(row.completedAt),
    settlement_due_at: iso(row.settlementDueAt),
    verification_expires_at: iso(row.verificationExpiresAt),
    verification_locked_until: iso(row.verificationLockedUntil),
    verification_attempts_left: verificationAttemptsLeft(row, verificationMaxAttempts, new Date()),
    dispute: row.dispute ? { id: row.dispute.id, status: row.dispute.status } : null,
    refund: refund ? { amount: rupiah(refund.amount), status: refund.status } : null,
    late_payment: lateRefund ? { amount: rupiah(lateRefund.amount), refund_status: lateRefund.status } : null,
    has_review: row.review !== null,
    review: row.review
      ? {
          id: row.review.id,
          rating: row.review.rating,
          comment: row.review.comment,
          provider_reply: row.review.providerReply,
          provider_replied_at: iso(row.review.providerRepliedAt),
          created_at: row.review.createdAt.toISOString(),
          // H183 (usulan D baru, W7b): peserta order melihat penanda kalau admin menyembunyikannya.
          is_visible: row.review.isVisible,
        }
      : null,
    // Rumus yang sama dengan createReview (reviews.service.ts).
    review_deadline_at: shift(row.completedAt, reviewWindowDays * DAY_MS),
    cancelled_at: iso(row.cancelledAt),
    cancelled_by: row.cancelledBy,
    cancellation_reason: row.cancellationReason,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

/** Bentuk order seperti dilihat penampil tertentu. Field uang null untuk pendamping (usulan D300). */
type FullOrderDto = ReturnType<typeof toOrderDto>;
export type OrderDto = Omit<FullOrderDto, 'price'> & { price: FullOrderDto['price'] | null };

/** Satu-satunya tempat aturan data pendamping: jadwal dan alamat ya, uang tidak (Matriks 2.3, usulan D300). */
export function redactForCrew(dto: OrderDto): OrderDto {
  return { ...dto, price: null, payment: null, refund: null, late_payment: null };
}

export function toHistoryDto(row: OrderStatusHistory) {
  return {
    id: row.id.toString(),
    from_status: row.fromStatus,
    to_status: row.toStatus,
    actor: row.actor,
    changed_by_user_id: row.changedByUserId,
    reason: row.reason,
    metadata: row.metadata,
    created_at: row.createdAt.toISOString(),
  };
}
