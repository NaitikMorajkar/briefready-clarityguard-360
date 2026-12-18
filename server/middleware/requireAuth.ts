import { Request, Response, NextFunction } from 'express';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

interface AuthenticatedRequest extends Request {
  user?: { id: string; email: string };
}

let supabaseAdmin: SupabaseClient | null = null;

function getSupabaseAdmin(
  supabaseUrl?: string,
  supabaseServiceRoleKey?: string
): SupabaseClient | null {
  if (supabaseAdmin) {
    return supabaseAdmin;
  }

  const url = supabaseUrl ?? process.env.SUPABASE_URL;
  const key = supabaseServiceRoleKey ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    return null;
  }

  supabaseAdmin = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return supabaseAdmin;
}

export function isAuthConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
  supabaseUrl?: string,
  supabaseServiceRoleKey?: string
): void {
  const supabase = getSupabaseAdmin(supabaseUrl, supabaseServiceRoleKey);

  if (!supabase) {
    res.status(503).json({
      status: 'error',
      code: 'AUTH_NOT_CONFIGURED',
      message: 'Authentication is not configured on this server.',
    });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      status: 'error',
      code: 'NOT_AUTHENTICATED',
      message: 'Missing or invalid Authorization header. Expected Bearer token.',
    });
    return;
  }

  const token = authHeader.slice(7).trim();

  if (!token) {
    res.status(401).json({
      status: 'error',
      code: 'NOT_AUTHENTICATED',
      message: 'Missing or invalid Authorization header. Expected Bearer token.',
    });
    return;
  }

  // Verify the JWT with Supabase using the service role client.
  void supabase.auth
    .getUser(token)
    .then(({ data, error }) => {
      if (error || !data?.user) {
        res.status(401).json({
          status: 'error',
          code: 'SESSION_EXPIRED',
          message: 'Session expired or invalid token. Please sign in again.',
        });
        return;
      }

      req.user = {
        id: data.user.id,
        email: data.user.email ?? '',
      };

      next();
    })
    .catch(() => {
      res.status(401).json({
        status: 'error',
        code: 'SESSION_EXPIRED',
        message: 'Session expired or invalid token. Please sign in again.',
      });
    });
}

export type { AuthenticatedRequest };
