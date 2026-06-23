import { Router } from 'express';
import { asyncHandler } from '../../middleware/error';
import { validate } from '../../middleware/validate';
import { requireAuth } from '../../middleware/auth';
import * as controller from './preferences.controller';

export const preferencesRouter = Router();

preferencesRouter.use(requireAuth);

preferencesRouter.patch(
  '/',
  validate({ body: controller.updateSchema }),
  asyncHandler(controller.update),
);
