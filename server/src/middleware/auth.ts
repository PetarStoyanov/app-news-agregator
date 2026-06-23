import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from './error';

export interface JwtPayload {
  sub: string; // user id
}

/**
 * Verify the `Authorization: Bearer <token>` header. On success attaches
 * `req.userId`; on any missing/invalid/expired token responds 401. Uses HS256
 * and the secret from the environment only.
 */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(AppError.unauthorized('Missing or malformed Authorization header'));
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    const decoded = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] }) as JwtPayload;
    if (!decoded.sub) {
      next(AppError.unauthorized('Invalid token payload'));
      return;
    }
    req.userId = decoded.sub;
    next();
  } catch {
    next(AppError.unauthorized('Invalid or expired token'));
  }
};
