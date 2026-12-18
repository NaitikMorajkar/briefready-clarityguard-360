import express, { type NextFunction, type Request, type Response } from 'express';
import { healthRouter } from './routes/health.ts';
import {
  createRequestsRouter,
  type RequestsRouterDeps,
} from './routes/requests.ts';

export interface CreateAppOptions {
  requestsDeps?: RequestsRouterDeps;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = express();

  // CORS middleware for Netlify frontend and local development
  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestOrigin = req.headers.origin;
    const configuredOrigins = (process.env.CORS_ORIGIN ?? '')
      .split(',')
      .map((o) => o.trim().replace(/\/$/, ''))
      .filter(Boolean);

    const isAllowed =
      !requestOrigin ||
      configuredOrigins.includes('*') ||
      configuredOrigins.includes(requestOrigin) ||
      /^https:\/\/[a-z0-9-]+\.netlify\.app$/i.test(requestOrigin) ||
      /^http:\/\/localhost:\d+$/i.test(requestOrigin);

    if (requestOrigin && isAllowed) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    }

    // Security headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  });

  app.use(express.json({ limit: '100kb' }));

  app.use('/api', healthRouter);
  app.use('/api', createRequestsRouter(options.requestsDeps));

  app.use('/api', (_req, res) => {
    res.status(404).json({
      status: 'error',
      code: 'NOT_FOUND',
      message: 'The requested API endpoint does not exist.',
    });
  });

  // Safe JSON error handler for malformed JSON bodies, payload limits, and unexpected errors
  app.use(
    '/api',
    (
      err: Error & { status?: number; type?: string },
      _req: Request,
      res: Response,
      _next: NextFunction
    ) => {
      if (res.headersSent) {
        return;
      }

      if (err.type === 'entity.parse.failed') {
        res.status(400).json({
          status: 'error',
          code: 'MALFORMED_JSON',
          message: 'Request body contains invalid JSON.',
        });
        return;
      }

      if (err.type === 'entity.too.large') {
        res.status(413).json({
          status: 'error',
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request body exceeds the 100kb size limit.',
        });
        return;
      }

      res.status(500).json({
        status: 'error',
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected internal server error occurred.',
      });
    }
  );

  return app;
}
