import { z } from 'zod';

export const vaultProjectSchema = z.object({
  id: z.string().trim().min(1),
  userId: z.string().trim().min(1),
  projectName: z.string().trim().min(1).max(140),
  clientName: z.string().trim().max(120).optional().default(''),
  originalRequest: z.string().trim().min(1).max(25000),
  additionalContext: z.string().trim().max(25000).optional().default(''),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  lastOpenedAt: z.string().datetime().nullable().optional(),
  status: z.string().trim().min(1).max(80),
  extraction: z.unknown().nullable().optional(),
  signOffRecord: z.unknown().nullable().optional(),
  approvedScenario: z.unknown().nullable().optional(),
});

export type VaultProject = z.infer<typeof vaultProjectSchema>;

export const vaultProjectListItemSchema = z.object({
  id: z.string().trim().min(1),
  projectName: z.string().trim().min(1).max(140),
  clientName: z.string().trim().max(120).optional().default(''),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  lastOpenedAt: z.string().datetime().nullable().optional(),
  status: z.string().trim().min(1).max(80),
});

export type VaultProjectListItem = z.infer<typeof vaultProjectListItemSchema>;

export const saveProjectInputSchema = z.object({
  projectName: z.string().trim().min(1).max(140),
  clientName: z.string().trim().max(120).optional().default(''),
  originalRequest: z.string().trim().min(1).max(25000),
  additionalContext: z.string().trim().max(25000).optional().default(''),
  status: z.string().trim().min(1).max(80),
  extraction: z.unknown().nullable().optional(),
  signOffRecord: z.unknown().nullable().optional(),
  approvedScenario: z.unknown().nullable().optional(),
});

export type SaveProjectInput = z.input<typeof saveProjectInputSchema>;

export const renameProjectInputSchema = z.object({
  projectName: z.string().trim().min(1).max(140),
});

export type RenameProjectInput = z.input<typeof renameProjectInputSchema>;

export const vaultErrorSchema = z.object({
  status: z.literal('error'),
  code: z.string().min(1),
  message: z.string().min(1),
});

export type VaultError = z.infer<typeof vaultErrorSchema>;

export const vaultSuccessSchema = z.object({
  status: z.literal('ok'),
});

export type VaultSuccess = z.infer<typeof vaultSuccessSchema>;

export const vaultProjectResponseSchema = z.object({
  status: z.literal('ok'),
  project: vaultProjectSchema,
});

export type VaultProjectResponse = z.infer<typeof vaultProjectResponseSchema>;

export const vaultProjectListResponseSchema = z.object({
  status: z.literal('ok'),
  projects: z.array(vaultProjectListItemSchema),
});

export type VaultProjectListResponse = z.infer<typeof vaultProjectListResponseSchema>;

export const AUTH_ERROR_CODES = {
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  EMAIL_ALREADY_EXISTS: 'EMAIL_ALREADY_EXISTS',
  WEAK_PASSWORD: 'WEAK_PASSWORD',
  INVALID_EMAIL: 'INVALID_EMAIL',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  NOT_AUTHENTICATED: 'NOT_AUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  PROJECT_NOT_FOUND: 'PROJECT_NOT_FOUND',
  PROJECT_ACCESS_DENIED: 'PROJECT_ACCESS_DENIED',
  DATABASE_ERROR: 'DATABASE_ERROR',
} as const;

export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[keyof typeof AUTH_ERROR_CODES];
