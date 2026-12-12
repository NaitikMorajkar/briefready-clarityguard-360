import { z } from 'zod';

export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.literal('briefready-api'),
  framework: z.literal('ClarityGuard 360'),
  phase: z.literal('Phase 1 — Foundation'),
  timestamp: z.string().datetime(),
  uptimeSeconds: z.number().nonnegative(),
  environment: z.string().min(1),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
