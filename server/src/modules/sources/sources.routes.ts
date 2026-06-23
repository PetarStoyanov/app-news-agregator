import { Router } from 'express';
import { asyncHandler } from '../../middleware/error';
import { validate } from '../../middleware/validate';
import { requireAuth } from '../../middleware/auth';
import * as controller from './sources.controller';

export const sourcesRouter = Router();

// Every sources route is authenticated and scoped to req.userId in the service.
sourcesRouter.use(requireAuth);

sourcesRouter.get('/', asyncHandler(controller.list));

sourcesRouter.post('/', validate({ body: controller.createSchema }), asyncHandler(controller.create));

sourcesRouter.patch(
  '/:id',
  validate({ params: controller.idParamSchema, body: controller.updateSchema }),
  asyncHandler(controller.update),
);

sourcesRouter.delete(
  '/:id',
  validate({ params: controller.idParamSchema }),
  asyncHandler(controller.remove),
);
