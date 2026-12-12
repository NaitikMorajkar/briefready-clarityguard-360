import { Router } from 'express';
import { healthResponseSchema } from '../../shared/health.ts';
import { serverConfig } from '../config.ts';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  const payload = healthResponseSchema.parse({
    status: 'ok',
    service: 'briefready-api',
    framework: 'ClarityGuard 360',
    phase: 'Phase 1 — Foundation',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime() * 100) / 100,
    environment: serverConfig.NODE_ENV,
  });

  res.status(200).json(payload);
});
