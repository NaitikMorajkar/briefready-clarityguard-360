import { healthResponseSchema, type HealthResponse } from '../../shared/health';
import { apiUrl } from './base';

export interface HealthCheckSuccess {
  ok: true;
  data: HealthResponse;
  latencyMs: number;
  checkedAt: Date;
  targetUrl?: string;
}

export interface HealthCheckFailure {
  ok: false;
  error: string;
  latencyMs: number;
  checkedAt: Date;
  targetUrl?: string;
}

export type HealthCheckOutcome = HealthCheckSuccess | HealthCheckFailure;

export async function fetchBackendHealth(
  signal?: AbortSignal
): Promise<HealthCheckOutcome> {
  const startedAt = performance.now();
  const targetUrl = apiUrl('/api/health');

  try {
    const response = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal,
    });

    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    const checkedAt = new Date();

    if (!response.ok) {
      return {
        ok: false,
        error: `Backend responded with HTTP ${response.status} ${response.statusText}`,
        latencyMs,
        checkedAt,
        targetUrl,
      };
    }

    const rawBody: unknown = await response.json();
    const parsed = healthResponseSchema.safeParse(rawBody);

    if (!parsed.success) {
      return {
        ok: false,
        error: 'Backend response failed Zod schema validation.',
        latencyMs,
        checkedAt,
        targetUrl,
      };
    }

    return {
      ok: true,
      data: parsed.data,
      latencyMs,
      checkedAt,
      targetUrl,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    const rawMessage =
      err instanceof Error ? err.message : 'Unable to reach the backend service.';
    const isNetworkOrCors =
      err instanceof TypeError && /failed to fetch/i.test(rawMessage);
    const message = isNetworkOrCors
      ? `Network or CORS error reaching ${targetUrl}. Confirm the backend allows this site's Origin and VITE_API_BASE_URL is configured.`
      : rawMessage;

    return {
      ok: false,
      error: message,
      latencyMs,
      checkedAt: new Date(),
      targetUrl,
    };
  }
}
