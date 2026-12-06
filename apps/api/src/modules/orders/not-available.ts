/**
 * `LISTING_NOT_AVAILABLE` dengan sebab terstruktur (usulan D385, H164). Satu kode
 * untuk beberapa sebab, jadi sebabnya dikirim lewat `details[{ path: 'reason' }].value`
 * supaya frontend bisa memilih pesan yang tepat tanpa mengurai teks (D278).
 */

import { AppError } from '../../lib/errors';

export type NotAvailableReason =
  | 'TAXONOMY_INACTIVE'
  | 'MODE_NOT_SUPPORTED'
  | 'OUT_OF_RADIUS'
  | 'NO_DURATION'
  | 'NO_WORKER_AVAILABLE'
  | 'LISTING_INACTIVE';

export function notAvailable(message: string, reason: NotAvailableReason): AppError {
  return new AppError('LISTING_NOT_AVAILABLE', message, { details: [{ path: 'reason', message, value: reason }] });
}
