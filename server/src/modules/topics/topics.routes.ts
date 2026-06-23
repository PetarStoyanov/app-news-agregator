import { Router } from 'express';
import { asyncHandler } from '../../middleware/error';
import { validate } from '../../middleware/validate';
import { requireAuth } from '../../middleware/auth';
import * as controller from './topics.controller';

export const topicsRouter = Router();

topicsRouter.use(requireAuth);

topicsRouter.get('/', asyncHandler(controller.list));

topicsRouter.post('/', validate({ body: controller.createSchema }), asyncHandler(controller.create));

topicsRouter.delete(
  '/:id',
  validate({ params: controller.idParamSchema }),
  asyncHandler(controller.remove),
);
