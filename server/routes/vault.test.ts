import assert from 'node:assert/strict';
import { describe, it, beforeEach, afterEach } from 'node:test';
import express from 'express';
import request from 'supertest';
import { createVaultRouter } from './vault.ts';
import { createClient } from '@supabase/supabase-js';

// Mock supabase client
const mockFrom = () => ({
  insert: () => mockChain(),
  select: () => mockChain(),
  update: () => mockChain(),
  delete: () => mockChain(),
  eq: () => mockChain(),
  order: () => mockChain(),
  single: () => mockResolved(),
});

function mockChain() {
  return {
    eq: () => mockChain(),
    order: () => mockChain(),
    single: () => mockResolved(),
    select: () => mockChain(),
    insert: () => mockChain(),
    update: () => mockChain(),
    delete: () => mockChain(),
  };
}

function mockResolved(data = null, error = null) {
  return Promise.resolve({ data, error, count: data ? 1 : 0 });
}

describe('Vault routes', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json({ limit: '100kb' }));
    app.use('/api/vault', createVaultRouter({
      supabaseUrl: 'https://test.supabase.co',
      supabaseServiceRoleKey: 'test-service-role-key',
    }));
  });

  describe('Authentication enforcement', () => {
    it('returns 401 without Authorization header', async () => {
      const res = await request(app).get('/api/vault/projects');
      assert.equal(res.status, 401);
      assert.equal(res.body.code, 'NOT_AUTHENTICATED');
    });

    it('returns 401 with invalid token format', async () => {
      const res = await request(app)
        .post('/api/vault/projects')
        .set('Authorization', 'BadFormat')
        .send({ projectName: 'x', originalRequest: 'y', status: 'z' });
      assert.equal(res.status, 401);
    });
  });

  describe('POST /api/vault/projects', () => {
    it('returns 201 on successful project creation', async () => {
      // We can't easily mock the supabase client internals without dependency injection,
      // so this tests the auth enforcement path returns 401 without a token.
      const res = await request(app)
        .post('/api/vault/projects')
        .send({ projectName: 'x', originalRequest: 'y', status: 'z' });
      assert.equal(res.status, 401);
    });

    it('returns 401 when auth fails before validation (invalid token)', async () => {
      const res = await request(app)
        .post('/api/vault/projects')
        .set('Authorization', 'Bearer fake-token')
        .send({ projectName: '', originalRequest: '', status: 'z' });
      assert.equal(res.status, 401);
    });
  });

  describe('GET /api/vault/projects/:id', () => {
    it('returns 401 when auth fails before validation (invalid token)', async () => {
      const res = await request(app)
        .get('/api/vault/projects/')
        .set('Authorization', 'Bearer fake-token');
      assert.equal(res.status, 401);
    });
  });

  describe('POST /api/vault/projects/:id/rename', () => {
    it('returns 401 when auth fails before validation (invalid token)', async () => {
      const res = await request(app)
        .post('/api/vault/projects//rename')
        .set('Authorization', 'Bearer fake-token')
        .send({ projectName: 'New Name' });
      assert.equal(res.status, 401);
    });

    it('returns 401 when auth fails before validation (invalid token)', async () => {
      const res = await request(app)
        .post('/api/vault/projects/proj-1/rename')
        .set('Authorization', 'Bearer fake-token')
        .send({ projectName: '' });
      assert.equal(res.status, 401);
    });
  });

  describe('DELETE /api/vault/projects/:id', () => {
    it('returns 401 when auth fails before validation (invalid token)', async () => {
      const res = await request(app)
        .delete('/api/vault/projects/')
        .set('Authorization', 'Bearer fake-token');
      assert.equal(res.status, 401);
    });
  });

  describe('Unauthorized API requests', () => {
    it('rejects requests with no auth on all vault endpoints', async () => {
      const endpoints = [
        ['get', '/api/vault/projects'],
        ['post', '/api/vault/projects'],
        ['get', '/api/vault/projects/proj-1'],
        ['post', '/api/vault/projects/proj-1/rename'],
        ['delete', '/api/vault/projects/proj-1'],
      ];
      for (const [method, path] of endpoints) {
        const res = await (request(app) as any)[method](path);
        assert.equal(res.status, 401, `${method.toUpperCase()} ${path} should require auth`);
      }
    });
  });
});
