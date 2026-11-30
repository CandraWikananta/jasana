/**
 * Parameter sistem publik (usulan D332). Tanpa login, di belakang limit global per IP.
 * Rute admin (GET dan PATCH /admin/settings) di admin.routes.ts.
 */

import { Router } from 'express';
import * as controller from './settings.controller';

export function createPublicSettingsRouter(): Router {
  const router = Router();
  router.get('/', controller.listPublic);
  return router;
}
