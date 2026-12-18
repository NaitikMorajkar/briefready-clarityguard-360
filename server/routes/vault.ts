import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  requireAuth,
  type AuthenticatedRequest,
  isAuthConfigured,
} from '../middleware/requireAuth.ts';
import {
  vaultProjectSchema,
  vaultProjectListItemSchema,
  saveProjectInputSchema,
  vaultErrorSchema,
  vaultSuccessSchema,
  vaultProjectResponseSchema,
  vaultProjectListResponseSchema,
  AUTH_ERROR_CODES,
  type AuthErrorCode,
} from '../../shared/vault.ts';

export interface VaultRouterDeps {
  supabaseUrl?: string;
  supabaseServiceRoleKey?: string;
}

let supabaseAdmin: SupabaseClient | null = null;

function getSupabaseAdmin(deps: VaultRouterDeps): SupabaseClient | null {
  if (supabaseAdmin) {
    return supabaseAdmin;
  }

  const url = deps.supabaseUrl ?? process.env.SUPABASE_URL;
  const key = deps.supabaseServiceRoleKey ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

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

function mapDbError(err: unknown): { code: AuthErrorCode; message: string } {
  const message = err instanceof Error ? err.message : 'Database error.';
  return {
    code: AUTH_ERROR_CODES.DATABASE_ERROR,
    message,
  };
}

function notFound(message: string = 'Project not found.') {
  return {
    status: 'error',
    code: AUTH_ERROR_CODES.PROJECT_NOT_FOUND as AuthErrorCode,
    message,
  };
}

function accessDenied(message: string = 'You do not have access to this project.') {
  return {
    status: 'error',
    code: AUTH_ERROR_CODES.PROJECT_ACCESS_DENIED as AuthErrorCode,
    message,
  };
}

export function createVaultRouter(deps: VaultRouterDeps = {}): Router {
  const router = Router();
  const supabase = getSupabaseAdmin(deps);

  if (!supabase) {
    // Auth not configured - all vault routes return 503
    router.use((_req, res) => {
      res.status(503).json({
        status: 'error',
        code: 'AUTH_NOT_CONFIGURED',
        message: 'Authentication and vault are not configured on this server.',
      });
    });
    return router;
  }

  // All vault routes require authentication
  const authMiddleware = (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    requireAuth(req, res, next, deps.supabaseUrl, deps.supabaseServiceRoleKey);
  };
  router.use(authMiddleware);

  // POST /api/vault/projects - Create a new project
  router.post('/projects', async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({
          status: 'error',
          code: AUTH_ERROR_CODES.NOT_AUTHENTICATED,
          message: 'User not identified in session.',
        });
        return;
      }

      const bodyValidation = saveProjectInputSchema.safeParse(req.body);
      if (!bodyValidation.success) {
        res.status(400).json({
          status: 'error',
          code: 'INVALID_REQUEST_BODY',
          message: 'Invalid project save request body.',
          details: bodyValidation.error.issues.map((issue) => ({
            code: 'INVALID_FIELD',
            field: issue.path.join('.') || 'root',
            message: issue.message,
          })),
        });
        return;
      }

      const input = bodyValidation.data;
      const now = new Date().toISOString();

      const { data, error } = await supabase
        .from('projects')
        .insert({
          user_id: userId,
          project_name: input.projectName,
          client_name: input.clientName,
          original_request: input.originalRequest,
          additional_context: input.additionalContext,
          status: input.status,
          extraction: input.extraction ?? null,
          sign_off_record: input.signOffRecord ?? null,
          approved_scenario: input.approvedScenario ?? null,
          created_at: now,
          updated_at: now,
        })
        .select()
        .single();

      if (error) {
        throw error;
      }

      const project = {
        id: data.id,
        userId: data.user_id,
        projectName: data.project_name,
        clientName: data.client_name ?? '',
        originalRequest: data.original_request,
        additionalContext: data.additional_context ?? '',
        createdAt: data.created_at,
        updatedAt: data.updated_at,
        lastOpenedAt: data.last_opened_at ?? null,
        status: data.status,
        extraction: data.extraction ?? null,
        signOffRecord: data.sign_off_record ?? null,
        approvedScenario: data.approved_scenario ?? null,
      };

      const payload = vaultProjectResponseSchema.parse({
        status: 'ok',
        project,
      });

      res.status(201).json(payload);
    } catch (err) {
      const mapped = mapDbError(err);
      res.status(500).json({
        status: 'error',
        code: mapped.code,
        message: mapped.message,
      });
    }
  });

  // GET /api/vault/projects - List user's projects
  router.get('/projects', async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({
          status: 'error',
          code: AUTH_ERROR_CODES.NOT_AUTHENTICATED,
          message: 'User not identified in session.',
        });
        return;
      }

      const { data, error } = await supabase
        .from('projects')
        .select(
          'id, project_name, client_name, created_at, updated_at, last_opened_at, status'
        )
        .eq('user_id', userId)
        .order('updated_at', { ascending: false });

      if (error) {
        throw error;
      }

      const projects = (data ?? []).map((row: unknown) => ({
        id: (row as { id: string }).id,
        projectName: (row as { project_name: string }).project_name,
        clientName: (row as { client_name: string | null }).client_name ?? '',
        createdAt: (row as { created_at: string }).created_at,
        updatedAt: (row as { updated_at: string }).updated_at,
        lastOpenedAt: (row as { last_opened_at: string | null }).last_opened_at ?? null,
        status: (row as { status: string }).status,
      }));

      const validated = z.array(vaultProjectListItemSchema).safeParse(projects);
      if (!validated.success) {
        res.status(500).json({
          status: 'error',
          code: AUTH_ERROR_CODES.DATABASE_ERROR,
          message: 'Failed to validate project list.',
        });
        return;
      }

      const payload = vaultProjectListResponseSchema.parse({
        status: 'ok',
        projects: validated.data,
      });

      res.status(200).json(payload);
    } catch (err) {
      const mapped = mapDbError(err);
      res.status(500).json({
        status: 'error',
        code: mapped.code,
        message: mapped.message,
      });
    }
  });

  // GET /api/vault/projects/:id - Get a specific project (ownership enforced)
  router.get('/projects/:id', async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({
          status: 'error',
          code: AUTH_ERROR_CODES.NOT_AUTHENTICATED,
          message: 'User not identified in session.',
        });
        return;
      }

      const projectId = req.params.id;
      if (!projectId || projectId.length < 1) {
        res.status(400).json({
          status: 'error',
          code: 'INVALID_PROJECT_ID',
          message: 'A valid project ID is required.',
        });
        return;
      }

      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .eq('user_id', userId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // No rows returned
          res.status(404).json(notFound());
          return;
        }
        throw error;
      }

      // Touch last_opened_at
      void supabase
        .from('projects')
        .update({ last_opened_at: new Date().toISOString() })
        .eq('id', projectId)
        .eq('user_id', userId);

      const project = {
        id: data.id,
        userId: data.user_id,
        projectName: data.project_name,
        clientName: data.client_name ?? '',
        originalRequest: data.original_request,
        additionalContext: data.additional_context ?? '',
        createdAt: data.created_at,
        updatedAt: data.updated_at,
        lastOpenedAt: data.last_opened_at ?? null,
        status: data.status,
        extraction: data.extraction ?? null,
        signOffRecord: data.sign_off_record ?? null,
        approvedScenario: data.approved_scenario ?? null,
      };

      const payload = vaultProjectResponseSchema.parse({
        status: 'ok',
        project,
      });

      res.status(200).json(payload);
    } catch (err) {
      const mapped = mapDbError(err);
      res.status(500).json({
        status: 'error',
        code: mapped.code,
        message: mapped.message,
      });
    }
  });

  // POST /api/vault/projects/:id/rename - Rename a project (ownership enforced)
  router.post(
    '/projects/:id/rename',
    async (req: AuthenticatedRequest, res) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          res.status(401).json({
            status: 'error',
            code: AUTH_ERROR_CODES.NOT_AUTHENTICATED,
            message: 'User not identified in session.',
          });
          return;
        }

        const projectId = req.params.id;
        if (!projectId || projectId.length < 1) {
          res.status(400).json({
            status: 'error',
            code: 'INVALID_PROJECT_ID',
            message: 'A valid project ID is required.',
          });
          return;
        }

        const bodyValidation = z
          .object({ projectName: z.string().trim().min(1).max(140) })
          .safeParse(req.body);
        if (!bodyValidation.success) {
          res.status(400).json({
            status: 'error',
            code: 'INVALID_REQUEST_BODY',
            message: 'Invalid rename request body.',
            details: bodyValidation.error.issues.map((issue) => ({
              code: 'INVALID_FIELD',
              field: issue.path.join('.') || 'root',
              message: issue.message,
            })),
          });
          return;
        }

        const { data, error } = await supabase
          .from('projects')
          .update({
            project_name: bodyValidation.data.projectName,
            updated_at: new Date().toISOString(),
          })
          .eq('id', projectId)
          .eq('user_id', userId)
          .select()
          .single();

        if (error) {
          if (error.code === 'PGRST116') {
            res.status(404).json(notFound());
            return;
          }
          throw error;
        }

        const project = {
          id: data.id,
          userId: data.user_id,
          projectName: data.project_name,
          clientName: data.client_name ?? '',
          originalRequest: data.original_request,
          additionalContext: data.additional_context ?? '',
          createdAt: data.created_at,
          updatedAt: data.updated_at,
          lastOpenedAt: data.last_opened_at ?? null,
          status: data.status,
          extraction: data.extraction ?? null,
          signOffRecord: data.sign_off_record ?? null,
          approvedScenario: data.approved_scenario ?? null,
        };

        const payload = vaultProjectResponseSchema.parse({
          status: 'ok',
          project,
        });

        res.status(200).json(payload);
      } catch (err) {
        const mapped = mapDbError(err);
        res.status(500).json({
          status: 'error',
          code: mapped.code,
          message: mapped.message,
        });
      }
    }
  );

  // DELETE /api/vault/projects/:id - Delete a project (ownership enforced)
  router.delete('/projects/:id', async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({
          status: 'error',
          code: AUTH_ERROR_CODES.NOT_AUTHENTICATED,
          message: 'User not identified in session.',
        });
        return;
      }

      const projectId = req.params.id;
      if (!projectId || projectId.length < 1) {
        res.status(400).json({
          status: 'error',
          code: 'INVALID_PROJECT_ID',
          message: 'A valid project ID is required.',
        });
        return;
      }

      const { error } = await supabase
        .from('projects')
        .delete()
        .eq('id', projectId)
        .eq('user_id', userId);

      if (error) {
        throw error;
      }

      // Check if anything was actually deleted
      const { count } = await supabase
        .from('projects')
        .select('*', { count: 'exact', head: true })
        .eq('id', projectId)
        .eq('user_id', userId);

      if (count === 0) {
        // Verify the project existed at all (for another user)
        const { data: existing } = await supabase
          .from('projects')
          .select('id')
          .eq('id', projectId)
          .single();

        if (!existing) {
          res.status(404).json(notFound());
          return;
        }

        res.status(403).json(accessDenied());
        return;
      }

      const payload = vaultSuccessSchema.parse({ status: 'ok' });
      res.status(200).json(payload);
    } catch (err) {
      const mapped = mapDbError(err);
      res.status(500).json({
        status: 'error',
        code: mapped.code,
        message: mapped.message,
      });
    }
  });

  return router;
}

export const vaultRouter = createVaultRouter();
