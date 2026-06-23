import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error';
import { authRouter } from './modules/auth/auth.routes';
import { sourcesRouter } from './modules/sources/sources.routes';
import { topicsRouter } from './modules/topics/topics.routes';
import { preferencesRouter } from './modules/preferences/preferences.routes';
import { feedRouter, articlesRouter } from './modules/articles/articles.routes';
import { refreshRouter } from './modules/refresh/refresh.routes';

/**
 * Build the Express app without starting a listener, so tests can import it and
 * drive it with supertest. Middleware order: security headers → CORS → JSON
 * body (size-limited) → routes → JSON 404 → centralized error handler (last).
 */
export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: env.corsOrigin }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/sources', sourcesRouter);
  app.use('/api/topics', topicsRouter);
  app.use('/api/preferences', preferencesRouter);
  app.use('/api/feed', feedRouter);
  app.use('/api/articles', articlesRouter);
  app.use('/api/refresh', refreshRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export const app = createApp();
