import type { Request, Response, NextFunction } from 'express';

interface RateLimitStore {
  [key: string]: {
    count: number;
    resetTime: number;
  };
}

interface RateLimiterOptions {
  windowMs?: number;
  maxRequests?: number;
  keyGenerator?: (req: Request) => string;
}

const DEFAULT_WINDOW_MS = 60_000; // 1 minute
const DEFAULT_MAX_REQUESTS = 30; // 30 requests per window

function defaultKeyGenerator(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? 'unknown';
}

export function createRateLimiter(options: RateLimiterOptions = {}) {
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const maxRequests = options.maxRequests ?? DEFAULT_MAX_REQUESTS;
  const keyGenerator = options.keyGenerator ?? defaultKeyGenerator;

  const store: RateLimitStore = {};

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = keyGenerator(req);
    const now = Date.now();
    const record = store[key];

    // Clean up expired entries
    if (record && now > record.resetTime) {
      delete store[key];
    }

    const current = store[key];

    if (!current) {
      store[key] = { count: 1, resetTime: now + windowMs };
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(maxRequests - 1));
      res.setHeader('X-RateLimit-Reset', String(store[key].resetTime));
      next();
      return;
    }

    const remaining = Math.max(0, maxRequests - current.count);

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(current.resetTime));

    if (current.count >= maxRequests) {
      res.status(429).json({
        status: 'error',
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please try again later.',
        retryAfter: Math.ceil((current.resetTime - now) / 1000),
      });
      return;
    }

    current.count += 1;
    res.setHeader('X-RateLimit-Remaining', String(maxRequests - current.count));
    next();
  };
}

export type { RateLimiterOptions };
