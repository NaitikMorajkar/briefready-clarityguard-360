import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  vaultProjectSchema,
  vaultProjectListItemSchema,
  saveProjectInputSchema,
  renameProjectInputSchema,
  vaultErrorSchema,
  vaultSuccessSchema,
  vaultProjectResponseSchema,
  vaultProjectListResponseSchema,
  AUTH_ERROR_CODES,
} from '../../shared/vault.ts';

describe('Shared vault schemas', () => {
  describe('vaultProjectSchema', () => {
    it('accepts a valid project', () => {
      const valid = {
        id: 'proj-1',
        userId: 'user-1',
        projectName: 'My Project',
        clientName: 'Acme',
        originalRequest: 'Build a login page',
        additionalContext: 'Use React',
        createdAt: '2026-12-17T10:00:00Z',
        updatedAt: '2026-12-17T10:00:00Z',
        lastOpenedAt: null,
        status: 'Requirements extracted',
        extraction: null,
        signOffRecord: null,
        approvedScenario: null,
      };
      const result = vaultProjectSchema.safeParse(valid);
      assert.equal(result.success, true);
    });

    it('rejects empty projectName', () => {
      const result = vaultProjectSchema.safeParse({
        id: 'p',
        userId: 'u',
        projectName: '',
        originalRequest: 'x',
        createdAt: '2026-12-17T10:00:00Z',
        updatedAt: '2026-12-17T10:00:00Z',
        status: 'x',
      });
      assert.equal(result.success, false);
    });

    it('rejects projectName over 140 chars', () => {
      const result = vaultProjectSchema.safeParse({
        id: 'p',
        userId: 'u',
        projectName: 'a'.repeat(141),
        originalRequest: 'x',
        createdAt: '2026-12-17T10:00:00Z',
        updatedAt: '2026-12-17T10:00:00Z',
        status: 'x',
      });
      assert.equal(result.success, false);
    });
  });

  describe('saveProjectInputSchema', () => {
    it('accepts valid input', () => {
      const result = saveProjectInputSchema.safeParse({
        projectName: 'Project',
        originalRequest: 'Build it',
        status: 'Saved — awaiting analysis',
      });
      assert.equal(result.success, true);
    });

    it('rejects empty originalRequest', () => {
      const result = saveProjectInputSchema.safeParse({
        projectName: 'Project',
        originalRequest: '',
        status: 'x',
      });
      assert.equal(result.success, false);
    });
  });

  describe('renameProjectInputSchema', () => {
    it('accepts valid rename', () => {
      assert.equal(renameProjectInputSchema.safeParse({ projectName: 'New Name' }).success, true);
    });
    it('rejects empty name', () => {
      assert.equal(renameProjectInputSchema.safeParse({ projectName: '' }).success, false);
    });
  });

  describe('vaultErrorSchema', () => {
    it('accepts valid error', () => {
      assert.equal(
        vaultErrorSchema.safeParse({ status: 'error', code: 'PROJECT_NOT_FOUND', message: 'not found' }).success,
        true,
      );
    });
  });

  describe('AUTH_ERROR_CODES', () => {
    it('defines all expected codes', () => {
      assert.equal(AUTH_ERROR_CODES.PROJECT_NOT_FOUND, 'PROJECT_NOT_FOUND');
      assert.equal(AUTH_ERROR_CODES.PROJECT_ACCESS_DENIED, 'PROJECT_ACCESS_DENIED');
      assert.equal(AUTH_ERROR_CODES.NOT_AUTHENTICATED, 'NOT_AUTHENTICATED');
      assert.equal(AUTH_ERROR_CODES.FORBIDDEN, 'FORBIDDEN');
      assert.equal(AUTH_ERROR_CODES.SESSION_EXPIRED, 'SESSION_EXPIRED');
    });
  });

  describe('vaultProjectResponseSchema', () => {
    it('accepts valid response', () => {
      assert.equal(
        vaultProjectResponseSchema.safeParse({ status: 'ok', project: { id: 'p', userId: 'u', projectName: 'n', originalRequest: 'x', createdAt: '2026-12-17T10:00:00Z', updatedAt: '2026-12-17T10:00:00Z', status: 'x' } }).success,
        true,
      );
    });
  });

  describe('vaultProjectListResponseSchema', () => {
    it('accepts valid list response', () => {
      assert.equal(
        vaultProjectListResponseSchema.safeParse({
          status: 'ok',
          projects: [{ id: 'p', projectName: 'n', createdAt: '2026-12-17T10:00:00Z', updatedAt: '2026-12-17T10:00:00Z', status: 'x' }],
        }).success,
        true,
      );
    });
  });

  describe('vaultSuccessSchema', () => {
    it('accepts success response', () => {
      assert.equal(vaultSuccessSchema.safeParse({ status: 'ok' }).success, true);
    });
  });
});
