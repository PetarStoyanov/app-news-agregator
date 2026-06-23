import { Router } from 'express';
import { asyncHandler } from '../../middleware/error';
import { validate } from '../../middleware/validate';
import { requireAuth } from '../../middleware/auth';
import * as controller from './auth.controller';

export const authRouter = Router();

authRouter.post(
  '/register',
  validate({ body: controller.registerSchema }),
  asyncHandler(controller.register),
);

authRouter.post('/login', validate({ body: controller.loginSchema }), asyncHandler(controller.login));

authRouter.get('/me', requireAuth, asyncHandler(controller.me));
