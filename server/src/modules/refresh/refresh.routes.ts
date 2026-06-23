import { Router } from 'express';
import { asyncHandler } from '../../middleware/error';
import { requireAuth } from '../../middleware/auth';
import * as controller from './refresh.controller';

// POST /api/refresh — run the ingest pipeline for the caller's active sources.
export const refreshRouter = Router();
refreshRouter.use(requireAuth);
refreshRouter.post('/', asyncHandler(controller.refresh));
