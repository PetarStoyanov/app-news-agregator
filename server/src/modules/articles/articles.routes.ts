import { Router } from 'express';
import { asyncHandler } from '../../middleware/error';
import { validate } from '../../middleware/validate';
import { requireAuth } from '../../middleware/auth';
import * as controller from './articles.controller';

// GET /api/feed — the unified, ranked, filterable feed.
export const feedRouter = Router();
feedRouter.use(requireAuth);
feedRouter.get('/', validate({ query: controller.feedQuerySchema }), asyncHandler(controller.getFeed));

// PATCH /api/articles/:id — per-article read/save/hide interactions.
export const articlesRouter = Router();
articlesRouter.use(requireAuth);
articlesRouter.patch(
  '/:id',
  validate({ params: controller.idParamSchema, body: controller.updateSchema }),
  asyncHandler(controller.update),
);
