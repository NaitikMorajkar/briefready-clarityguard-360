import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  mapSupabaseErrorCode,
  formatAuthErrorMessage,
  userToAuthUser,
  sessionToAuthSession,
  isAuthLoadingState,
  isAuthenticatedState,
  getAuthUser,
  getAuthError,
  initialAuthState,
} from './auth';
import type { AuthErrorCode } from '../../shared/vault';

describe('Auth helpers', () => {
  describe('mapSupabaseErrorCode', () => {
    it('maps invalid login to INVALID_CREDENTIALS', () => {
      assert.equal(mapSupabaseErrorCode('Invalid login'), 'INVALID_CREDENTIALS');
    });
    it('maps user already registered to EMAIL_ALREADY_EXISTS', () => {
      assert.equal(
        mapSupabaseErrorCode('User already registered'),
        'EMAIL_ALREADY_EXISTS',
      );
    });
    it('maps weak password to WEAK_PASSWORD', () => {
      assert.equal(
        mapSupabaseErrorCode('Password should be at least 6 characters'),
        'WEAK_PASSWORD',
      );
    });
    it('maps invalid email to INVALID_EMAIL', () => {
      assert.equal(mapSupabaseErrorCode('Invalid email'), 'INVALID_EMAIL');
    });
    it('maps expired JWT to SESSION_EXPIRED', () => {
      assert.equal(mapSupabaseErrorCode('JWT expired'), 'SESSION_EXPIRED');
    });
    it('maps unknown errors to DATABASE_ERROR', () => {
      assert.equal(mapSupabaseErrorCode('unknown error'), 'DATABASE_ERROR');
    });
    it('handles undefined', () => {
      assert.equal(mapSupabaseErrorCode(undefined), 'DATABASE_ERROR');
    });
  });

  describe('formatAuthErrorMessage', () => {
    it('returns user-friendly message for INVALID_CREDENTIALS', () => {
      assert.equal(
        formatAuthErrorMessage('INVALID_CREDENTIALS'),
        'Invalid email or password. Please try again.',
      );
    });
    it('returns user-friendly message for EMAIL_ALREADY_EXISTS', () => {
      assert.equal(
        formatAuthErrorMessage('EMAIL_ALREADY_EXISTS'),
        'An account with this email already exists. Please sign in instead.',
      );
    });
    it('returns user-friendly message for DATABASE_ERROR', () => {
      assert.equal(
        formatAuthErrorMessage('DATABASE_ERROR'),
        'A database error occurred. Please try again.',
      );
    });
    it('returns fallback for unknown code', () => {
      assert.equal(
        formatAuthErrorMessage('UNKNOWN_CODE' as AuthErrorCode),
        'An unexpected authentication error occurred.',
      );
    });
  });

  describe('userToAuthUser', () => {
    it('maps user fields correctly', () => {
      const result = userToAuthUser({
        id: 'user-123',
        email: 'alice@example.com',
        created_at: '2026-01-01T00:00:00Z',
      });
      assert.equal(result.id, 'user-123');
      assert.equal(result.email, 'alice@example.com');
      assert.equal(result.createdAt, '2026-01-01T00:00:00Z');
    });
    it('handles missing created_at', () => {
      const result = userToAuthUser({ id: 'u', email: 'a@b.c' });
      assert.equal(result.createdAt, null);
    });
  });

  describe('sessionToAuthSession', () => {
    it('maps session fields correctly', () => {
      const result = sessionToAuthSession({
        access_token: 'token-abc',
        user: {
          id: 'user-123',
          email: 'alice@example.com',
          created_at: '2026-01-01T00:00:00Z',
        },
      });
      assert.equal(result.accessToken, 'token-abc');
      assert.equal(result.user?.id, 'user-123');
      assert.equal(result.user?.email, 'alice@example.com');
    });
    it('handles null access_token', () => {
      const result = sessionToAuthSession({
        access_token: null,
        user: null,
      });
      assert.equal(result.accessToken, null);
      assert.equal(result.user, null);
    });
    it('handles missing user email', () => {
      const result = sessionToAuthSession({
        access_token: 'tok',
        user: { id: 'u', email: undefined },
      });
      assert.equal(result.user?.email, '');
    });
  });

  describe('state helpers', () => {
    it('isAuthLoadingState detects loading', () => {
      assert.equal(isAuthLoadingState(initialAuthState()), true);
      assert.equal(
        isAuthLoadingState({ status: 'authenticated', user: { id: 'u', email: 'a@b.c', createdAt: null } } as any),
        false,
      );
    });
    it('isAuthenticatedState detects authenticated', () => {
      assert.equal(
        isAuthenticatedState({
          status: 'authenticated',
          user: { id: 'u', email: 'a@b.c', createdAt: null },
        } as any),
        true,
      );
      assert.equal(
        isAuthenticatedState({ status: 'unauthenticated' }),
        false,
      );
    });
    it('getAuthUser returns user when authenticated', () => {
      const user = { id: 'u', email: 'a@b.c', createdAt: null };
      assert.equal(
        getAuthUser({ status: 'authenticated', user } as any),
        user,
      );
      assert.equal(getAuthUser({ status: 'unauthenticated' }), null);
    });
    it('getAuthError returns error when error state', () => {
      assert.equal(getAuthError({ status: 'error', error: 'bad' }), 'bad');
      assert.equal(getAuthError({ status: 'unauthenticated' }), null);
    });
    it('initialAuthState returns loading', () => {
      assert.equal(initialAuthState().status, 'loading');
    });
  });
});
