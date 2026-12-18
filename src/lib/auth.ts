import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AuthState, AuthUser, AuthSession } from '../types/auth';
import type { AuthErrorCode } from '../../shared/vault';
export type { AuthErrorCode };

let SUPABASE_URL: string | undefined;
let SUPABASE_ANON_KEY: string | undefined;
try {
  SUPABASE_URL = import.meta.env?.VITE_SUPABASE_URL;
  SUPABASE_ANON_KEY = import.meta.env?.VITE_SUPABASE_ANON_KEY;
} catch {
  SUPABASE_URL = undefined;
  SUPABASE_ANON_KEY = undefined;
}

export function isAuthConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

let supabaseClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isAuthConfigured()) {
    return null;
  }
  if (!supabaseClient) {
    supabaseClient = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'briefready.auth.v1',
      },
    });
  }
  return supabaseClient;
}

export function mapSupabaseErrorCode(code: string | undefined): AuthErrorCode {
  switch (code) {
    case 'Invalid login':
    case 'invalid_credentials':
    case 'Email not confirmed':
      return 'INVALID_CREDENTIALS';
    case 'User already registered':
      return 'EMAIL_ALREADY_EXISTS';
    case 'Password should be at least 6 characters':
      return 'WEAK_PASSWORD';
    case 'Invalid email':
      return 'INVALID_EMAIL';
    case 'JWT expired':
    case 'expired_jwt':
      return 'SESSION_EXPIRED';
    default:
      return 'DATABASE_ERROR';
  }
}

export function formatAuthErrorMessage(code: AuthErrorCode): string {
  switch (code) {
    case 'INVALID_CREDENTIALS':
      return 'Invalid email or password. Please try again.';
    case 'EMAIL_ALREADY_EXISTS':
      return 'An account with this email already exists. Please sign in instead.';
    case 'WEAK_PASSWORD':
      return 'Password must be at least 6 characters.';
    case 'INVALID_EMAIL':
      return 'Please enter a valid email address.';
    case 'SESSION_EXPIRED':
      return 'Your session has expired. Please sign in again.';
    case 'NOT_AUTHENTICATED':
      return 'You must be signed in to perform this action.';
    case 'FORBIDDEN':
      return 'You do not have permission to access this resource.';
    case 'PROJECT_NOT_FOUND':
      return 'Project not found.';
    case 'PROJECT_ACCESS_DENIED':
      return 'You do not have access to this project.';
    case 'DATABASE_ERROR':
      return 'A database error occurred. Please try again.';
    default:
      return 'An unexpected authentication error occurred.';
  }
}

export function userToAuthUser(user: {
  id: string;
  email: string;
  created_at?: string | null;
}): AuthUser {
  return {
    id: user.id,
    email: user.email,
    createdAt: user.created_at ?? null,
  };
}

export function sessionToAuthSession(session: {
  access_token: string | null;
  user: { id: string; email?: string | null; created_at?: string | null } | null;
}): AuthSession {
  return {
    accessToken: session.access_token ?? null,
    user: session.user ? userToAuthUser({ ...session.user, email: session.user.email ?? '' }) : null,
  };
}

export function isAuthLoadingState(state: AuthState): boolean {
  return state.status === 'loading';
}

export function isAuthenticatedState(state: AuthState): boolean {
  return state.status === 'authenticated';
}

export function getAuthUser(state: AuthState): AuthUser | null {
  if (state.status === 'authenticated') {
    return state.user;
  }
  return null;
}

export function getAuthError(state: AuthState): string | null {
  if (state.status === 'error') {
    return state.error;
  }
  return null;
}

export function initialAuthState(): AuthState {
  return { status: 'loading' };
}
