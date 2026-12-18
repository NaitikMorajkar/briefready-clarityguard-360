import { z } from 'zod';
import {
  type SaveProjectInput,
  type VaultProject,
  type VaultProjectListItem,
  type VaultError,
  type VaultProjectResponse,
  type VaultProjectListResponse,
  type VaultSuccess,
  vaultErrorSchema,
  vaultProjectResponseSchema,
  vaultProjectListResponseSchema,
  vaultSuccessSchema,
} from '../../shared/vault';
import { apiUrl } from '../api/base';

const DEFAULT_TIMEOUT_MS = 30_000;

export interface VaultApiOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  accessToken: string | null;
  method?: string;
  body?: unknown;
}

async function vaultRequest<TSuccessSchema extends z.ZodTypeAny>(
  path: string,
  options: VaultApiOptions & { schema: TSuccessSchema }
): Promise<
  | { ok: true; data: z.infer<TSuccessSchema> }
  | { ok: false; error: VaultError }
> {
  const { schema, fetchFn, accessToken, signal, timeoutMs, method, body } =
    options;
  const fetchImpl = fetchFn ?? fetch;
  const timeout = timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeout);

  if (signal) {
    signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const fetchOptions: RequestInit = {
      headers,
      signal: controller.signal,
      method: method ?? 'GET',
    };
    if (body !== undefined) {
      fetchOptions.body = JSON.stringify(body);
    }

    const response = await fetchImpl(apiUrl(path), fetchOptions);

    const rawText = await response.text();
    let rawBody: unknown = null;
    try {
      rawBody = rawText.trim().length > 0 ? JSON.parse(rawText) : null;
    } catch {
      rawBody = null;
    }

    if (!response.ok) {
      const parsedError = vaultErrorSchema.safeParse(rawBody);
      if (parsedError.success) {
        return { ok: false, error: parsedError.data };
      }
      return {
        ok: false,
        error: {
          status: 'error',
          code: 'HTTP_ERROR',
          message: `Request failed with HTTP ${response.status}.`,
        },
      };
    }

    const parsed = schema.safeParse(rawBody);
    if (!parsed.success) {
      return {
        ok: false,
        error: {
          status: 'error',
          code: 'INVALID_RESPONSE',
          message: 'The server returned an unexpected response format.',
        },
      };
    }

    return { ok: true, data: parsed.data };
  } catch (err) {
    if (timedOut) {
      return {
        ok: false,
        error: {
          status: 'error',
          code: 'TIMEOUT',
          message: 'The request timed out. Please try again.',
        },
      };
    }
    const detail = err instanceof Error ? err.message : '';
    const isNetworkFailure =
      err instanceof TypeError ||
      /fetch|network|connect|econnrefused/i.test(detail);
    return {
      ok: false,
      error: {
        status: 'error',
        code: isNetworkFailure ? 'NETWORK_ERROR' : 'UNEXPECTED_CLIENT_ERROR',
        message: isNetworkFailure
          ? 'Unable to connect to the BriefReady backend. Check that the server is running.'
          : 'An unexpected error occurred.',
      },
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function vaultSaveProject(
  input: SaveProjectInput,
  options: VaultApiOptions
): Promise<{ ok: true; project: VaultProject } | { ok: false; error: VaultError }> {
  const result = await vaultRequest(`/api/vault/projects`, {
    ...options,
    schema: vaultProjectResponseSchema,
    method: 'POST',
    body: input,
  });
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return { ok: true, project: result.data.project };
}

export async function vaultListProjects(
  options: VaultApiOptions
): Promise<
  | { ok: true; projects: VaultProjectListItem[] }
  | { ok: false; error: VaultError }
> {
  const result = await vaultRequest(`/api/vault/projects`, {
    ...options,
    schema: vaultProjectListResponseSchema,
    method: 'GET',
  });
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return { ok: true, projects: result.data.projects };
}

export async function vaultGetProject(
  projectId: string,
  options: VaultApiOptions
): Promise<{ ok: true; project: VaultProject } | { ok: false; error: VaultError }> {
  const result = await vaultRequest(
    `/api/vault/projects/${encodeURIComponent(projectId)}`,
    { ...options, schema: vaultProjectResponseSchema, method: 'GET' }
  );
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return { ok: true, project: result.data.project };
}

export async function vaultRenameProject(
  projectId: string,
  input: { projectName: string },
  options: VaultApiOptions
): Promise<{ ok: true; project: VaultProject } | { ok: false; error: VaultError }> {
  const result = await vaultRequest(
    `/api/vault/projects/${encodeURIComponent(projectId)}/rename`,
    { ...options, schema: vaultProjectResponseSchema, method: 'POST', body: input }
  );
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return { ok: true, project: result.data.project };
}

export async function vaultDeleteProject(
  projectId: string,
  options: VaultApiOptions
): Promise<{ ok: true } | { ok: false; error: VaultError }> {
  const result = await vaultRequest(
    `/api/vault/projects/${encodeURIComponent(projectId)}`,
    { ...options, schema: vaultSuccessSchema, method: 'DELETE' }
  );
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return { ok: true };
}
