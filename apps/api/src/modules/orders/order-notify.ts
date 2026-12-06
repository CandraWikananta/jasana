/**
 * Notifikasi order menurut tabel event D178 (turunan peta D58), ditambah
 * pembatalan (usulan D106). Baris ditulis DI DALAM transaksi, pengiriman
 * lewat `afterCommit` (jebakan 7).
 */

import type { NotificationRecipientRole, NotificationType, OrderStatus, Prisma } from '@jasana/database';
import { recordNotification, type Outgoing } from '../notifications/email-outbox';

/** Pihak-pihak order: client, pemilik usaha, dan penanggung jawab. */
export const parties = (tx: Prisma.TransactionClient, orderId: string) =>
  tx.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { clientId: true, providerProfile: { select: { userId: true } }, assignedWorker: { select: { userId: true } } },
  });

/**
 * Status yang punya langkah lapangan penanggung jawab (Matriks 2.3 sampai 2.7). Aksinya hanya ada di area
 * pekerja (D328), jadi pemilik yang juga penanggung jawab diarahkan ke sana selama order di status ini.
 * Himpunannya sama dengan FIELD_STATUSES di owner-order-detail.tsx (frontend).
 */
const FIELD_STATUSES = new Set<OrderStatus>(['PAID', 'ON_THE_WAY', 'ARRIVED', 'IN_PROGRESS', 'AWAITING_VERIFICATION']);

interface OrderParties {
  status: OrderStatus;
  clientId: string;
  ownerUserId: string;
  assigneeUserId: string | null;
}

/**
 * Usulan D369: peran penerima diturunkan dari pihak order SAAT notifikasi ditulis. Urutannya client,
 * pemilik, penanggung jawab, admin; selain itu `fallback` (penanggung jawab lama, H239). Pemilik yang juga
 * penanggung jawab: WORKER selama status lapangan, selain itu PROVIDER.
 */
export function recipientRoleFor(
  user: { id: string; role: string },
  p: OrderParties,
  fallback: NotificationRecipientRole,
): NotificationRecipientRole {
  if (user.id === p.clientId) return 'CLIENT';
  const isOwner = user.id === p.ownerUserId;
  const isAssignee = p.assigneeUserId !== null && user.id === p.assigneeUserId;
  if (isOwner && isAssignee) return FIELD_STATUSES.has(p.status) ? 'WORKER' : 'PROVIDER';
  if (isOwner) return 'PROVIDER';
  if (isAssignee) return 'WORKER';
  if (user.role === 'ADMIN') return 'ADMIN';
  return fallback;
}

export interface NotifyOptions {
  inApp?: boolean;
  email?: boolean;
  /** Memaksa peran semua penerima: tawaran Sekarang (OFFERED_WORKER) dan pendamping (WORKER). */
  role?: NotificationRecipientRole;
  /** Peran bagi penerima yang bukan pihak order maupun admin. Bawaan WORKER (penanggung jawab lama). */
  fallbackRole?: NotificationRecipientRole;
}

async function roleResolver(
  tx: Prisma.TransactionClient,
  orderId: string,
  options: NotifyOptions,
): Promise<(user: { id: string; role: string }) => NotificationRecipientRole> {
  const forced = options.role;
  if (forced) return () => forced;
  // Dibaca ulang dari transaksi, bukan dari objek `order` pemanggil: effects transitionOrder menerima baris
  // sebelum transisi, padahal peran pemilik-penanggung jawab bergantung pada status SESUDAHNYA.
  const row = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { status: true, clientId: true, providerProfile: { select: { userId: true } }, assignedWorker: { select: { userId: true } } },
  });
  const p: OrderParties = {
    status: row.status,
    clientId: row.clientId,
    ownerUserId: row.providerProfile.userId,
    assigneeUserId: row.assignedWorker?.userId ?? null,
  };
  const fallback = options.fallbackRole ?? 'WORKER';
  return (user) => recipientRoleFor(user, p, fallback);
}

export async function notifyUsers(
  tx: Prisma.TransactionClient,
  userIds: Array<string | null | undefined>,
  order: { id: string; orderNumber: string },
  title: string,
  detail: string,
  type: NotificationType = 'ORDER_STATUS',
  options: NotifyOptions = {},
): Promise<Outgoing[]> {
  const ids = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  const users = await tx.user.findMany({ where: { id: { in: ids } }, select: { id: true, email: true, fullName: true, role: true } });
  const roleOf = await roleResolver(tx, order.id, options);
  const out: Outgoing[] = [];
  for (const user of users) {
    const recipientRole = roleOf(user);
    out.push(
      ...(await recordNotification(tx, {
        userId: user.id,
        type,
        title: `${title} (${order.orderNumber})`,
        body: detail,
        referenceType: 'order',
        referenceId: order.id,
        recipientRole,
        inApp: options.inApp,
        email:
          options.email === false
            ? undefined
            : {
                to: user.email,
                subject: `Jasana: ${title} ${order.orderNumber}`,
                text: `Halo ${user.fullName},\n\n${detail}\n\nNomor pesanan: ${order.orderNumber}`,
              },
      })),
    );
  }
  return out;
}
