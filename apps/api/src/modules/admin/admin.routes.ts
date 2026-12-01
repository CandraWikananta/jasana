/**
 * Rute `/admin` (PRD 4.3). Fase 2: pengajuan provider dan perubahan tipe.
 * Fase 3: katalog dan usulan taksonomi. Sesi 8b: antrean withdrawal.
 * Sesi 8c: antrean refund, jalur manual, dan sinkronisasi status ke Xendit (H106).
 * Sesi 8d: antrean sengketa, review, dan putusan T20/T21 (D133).
 * Sesi 10c: parameter sistem (D181) dan empat laporan (D180).
 *
 * `GET /admin/provider-applications/:id` tidak ada di daftar endpoint PRD,
 * tapi dibutuhkan D80: bucket e-KYC private, jadi admin hanya bisa membuka
 * berkasnya lewat signed URL yang dibuat endpoint ini.
 */

import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth';
import { requireAdmin } from '../../middlewares/rbac';
import { validate } from '../../middlewares/validate';
import * as controller from './admin.controller';
import * as reviews from '../reviews/reviews.controller';
import { adminReviewsQuerySchema, reviewParamsSchema, reviewVisibilitySchema } from '../reviews/reviews.schema';
import {
  applicationParamsSchema,
  listApplicationsQuerySchema,
  listTypeUpgradeQuerySchema,
  rejectApplicationSchema,
  typeUpgradeDecisionSchema,
} from './admin.schema';
import * as catalog from '../catalog/catalog.controller';
import {
  attributeParamsSchema,
  createAttributeSchema,
  createCategorySchema,
  createSubcategorySchema,
  idParamsSchema,
  updateAttributeSchema,
  updateCategorySchema,
  updateSubcategorySchema,
} from '../catalog/catalog.schema';
import * as taxonomy from '../taxonomy/taxonomy.controller';
import {
  adminListQuerySchema,
  decisionSchema,
  requestParamsSchema,
} from '../taxonomy/taxonomy.schema';
import * as refunds from '../refunds/refunds.controller';
import { adminRefundsQuerySchema, completeRefundSchema, refundParamsSchema } from '../refunds/refunds.schema';
import * as wallets from '../wallets/wallets.controller';
import * as disputes from '../disputes/disputes.controller';
import { adminDisputesQuerySchema, disputeParamsSchema, resolveDisputeSchema } from '../disputes/disputes.schema';
import * as settings from '../settings/settings.controller';
import { updateSettingsSchema } from '../settings/settings.schema';
import * as reports from '../reports/reports.controller';
import { pagedPeriodQuerySchema, periodQuerySchema } from '../reports/reports.schema';
import { adminWithdrawalsQuerySchema, rejectWithdrawalSchema, withdrawalParamsSchema } from '../wallets/wallets.schema';

export function createAdminRouter(): Router {
  const router = Router();
  router.use(requireAuth, requireAdmin);

  router.get(
    '/provider-applications',
    validate({ query: listApplicationsQuerySchema }),
    controller.listApplications,
  );
  router.get(
    '/provider-applications/:id',
    validate({ params: applicationParamsSchema }),
    controller.getApplication,
  );
  router.post(
    '/provider-applications/:id/approve',
    validate({ params: applicationParamsSchema }),
    controller.approveApplication,
  );
  router.post(
    '/provider-applications/:id/reject',
    validate({ params: applicationParamsSchema, body: rejectApplicationSchema }),
    controller.rejectApplication,
  );

  router.get(
    '/type-upgrade-requests',
    validate({ query: listTypeUpgradeQuerySchema }),
    controller.listTypeUpgradeRequests,
  );
  router.patch(
    '/type-upgrade-requests/:id',
    validate({ params: applicationParamsSchema, body: typeUpgradeDecisionSchema }),
    controller.decideTypeUpgrade,
  );

  // Fase 3: katalog (D72, D67). DELETE seluruhnya soft.
  // W7b: pohon lengkap termasuk nonaktif, karena GET publik hanya yang aktif.
  router.get('/catalog', catalog.adminCatalog);
  router.post('/categories', validate({ body: createCategorySchema }), catalog.createCategory);
  router.patch(
    '/categories/:id',
    validate({ params: idParamsSchema, body: updateCategorySchema }),
    catalog.updateCategory,
  );
  router.delete('/categories/:id', validate({ params: idParamsSchema }), catalog.deleteCategory);

  router.post('/subcategories', validate({ body: createSubcategorySchema }), catalog.createSubcategory);
  router.patch(
    '/subcategories/:id',
    validate({ params: idParamsSchema, body: updateSubcategorySchema }),
    catalog.updateSubcategory,
  );
  router.delete('/subcategories/:id', validate({ params: idParamsSchema }), catalog.deleteSubcategory);

  router.post(
    '/subcategories/:id/attributes',
    validate({ params: idParamsSchema, body: createAttributeSchema }),
    catalog.createAttribute,
  );
  router.patch(
    '/subcategories/:id/attributes/:attrId',
    validate({ params: attributeParamsSchema, body: updateAttributeSchema }),
    catalog.updateAttribute,
  );
  router.delete(
    '/subcategories/:id/attributes/:attrId',
    validate({ params: attributeParamsSchema }),
    catalog.deleteAttribute,
  );

  // Fase 3: usulan taksonomi (D74)
  router.get('/taxonomy-requests', validate({ query: adminListQuerySchema }), taxonomy.listForAdmin);
  router.patch(
    '/taxonomy-requests/:id',
    validate({ params: requestParamsSchema, body: decisionSchema }),
    taxonomy.decide,
  );

  // Sesi 8b: withdrawal (D134, usulan D138 dan D139)
  router.get('/withdrawals', validate({ query: adminWithdrawalsQuerySchema }), wallets.listWithdrawalsForAdmin);
  router.post('/withdrawals/:id/approve', validate({ params: withdrawalParamsSchema }), wallets.approveWithdrawal);
  router.post('/withdrawals/:id/reject', validate({ params: withdrawalParamsSchema, body: rejectWithdrawalSchema }), wallets.rejectWithdrawal);
  router.post('/withdrawals/:id/sync', validate({ params: withdrawalParamsSchema }), wallets.syncWithdrawal);

  // Sesi 8c: refund (D136, usulan D140 sampai D143)
  router.get('/refunds', validate({ query: adminRefundsQuerySchema }), refunds.list);
  router.post('/refunds/:id/complete', validate({ params: refundParamsSchema, body: completeRefundSchema }), refunds.complete);
  router.post('/refunds/:id/sync', validate({ params: refundParamsSchema }), refunds.sync);

  // Sesi 8d: sengketa (D132, D133)
  router.get('/disputes', validate({ query: adminDisputesQuerySchema }), disputes.list);
  router.post('/disputes/:id/review', validate({ params: disputeParamsSchema }), disputes.review);
  router.post('/disputes/:id/resolve', validate({ params: disputeParamsSchema, body: resolveDisputeSchema }), disputes.resolve);

  // Sesi 10b: visibilitas review (D179), cache rating dihitung ulang di transaksi yang sama
  router.get('/reviews', validate({ query: adminReviewsQuerySchema }), reviews.listForAdmin);
  router.patch('/reviews/:id/visibility', validate({ params: reviewParamsSchema, body: reviewVisibilitySchema }), reviews.setVisibility);

  // Sesi 10c: parameter sistem (D181, usulan D198 dan D199)
  router.get('/settings', settings.list);
  router.patch('/settings', validate({ body: updateSettingsSchema }), settings.update);

  // Sesi 10c: laporan per hari WITA (D180, usulan D200 sampai D203)
  router.get('/reports/transactions', validate({ query: periodQuerySchema }), reports.transactions);
  router.get('/reports/revenue', validate({ query: periodQuerySchema }), reports.revenue);
  router.get('/reports/providers', validate({ query: pagedPeriodQuerySchema }), reports.providers);
  router.get('/reports/workers', validate({ query: pagedPeriodQuerySchema }), reports.workers);

  return router;
}
