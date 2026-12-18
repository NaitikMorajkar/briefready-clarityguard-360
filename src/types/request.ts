import { z } from 'zod';
import { signOffRecordSchema, type SignOffRecord } from './signOff';
import {
  extractErrorResponseSchema,
  extractSuccessResponseSchema,
  structuredExtractionResultSchema,
  type ConfidenceLevel,
  type EpistemicStatus,
  type ExtractErrorResponse,
  type ExtractSuccessResponse,
  type ExtractedItem,
  type ExtractionCategory,
  type SourceReference,
  type SourceType,
  type StructuredExtractionResult,
} from '../../shared/extraction';

export {
  extractErrorResponseSchema,
  extractSuccessResponseSchema,
  structuredExtractionResultSchema,
  type ConfidenceLevel,
  type EpistemicStatus,
  type ExtractErrorResponse,
  type ExtractSuccessResponse,
  type ExtractedItem,
  type ExtractionCategory,
  type SourceReference,
  type SourceType,
  type StructuredExtractionResult,
};

export const REQUEST_STATUS = {
  SAVED_AWAITING_ANALYSIS: 'Saved — awaiting analysis',
  EXTRACTED: 'Requirements extracted',
} as const;

export const requestStatusSchema = z.enum([
  REQUEST_STATUS.SAVED_AWAITING_ANALYSIS,
  REQUEST_STATUS.EXTRACTED,
]);

export type RequestStatus = z.infer<typeof requestStatusSchema>;

export const createProjectRequestSchema = z.object({
  projectName: z
    .string()
    .transform((value) => value.trim())
    .refine((value) => value.length > 0, {
      message: 'Project name is required.',
    })
    .refine((value) => value.length <= 140, {
      message: 'Project name must be 140 characters or fewer.',
    }),
  clientName: z
    .string()
    .transform((value) => value.trim())
    .refine((value) => value.length <= 120, {
      message: 'Client name must be 120 characters or fewer.',
    }),
  originalRequest: z
    .string()
    .transform((value) => value.trim())
    .refine((value) => value.length > 0, {
      message: 'Original client request is required.',
    }),
  additionalContext: z
    .string()
    .transform((value) => value.trim()),
});

export type CreateProjectRequestInput = z.input<typeof createProjectRequestSchema>;

export const projectRequestSchema = z.object({
  id: z.string().min(1),
  userId: z.string().trim().min(1).optional(),
  projectName: z.string().min(1),
  clientName: z.string(),
  originalRequest: z.string().min(1),
  additionalContext: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime().optional(),
  status: requestStatusSchema,
  extraction: structuredExtractionResultSchema.optional(),
  signOffRecord: signOffRecordSchema.optional(),
  approvedScenario: z.unknown().nullable().optional(),
});

export type ProjectRequest = z.infer<typeof projectRequestSchema>;
export type { SignOffRecord };

export const storedRequestsSchema = z.array(projectRequestSchema);

export type WorkspaceView =
  | 'dashboard'
  | 'new-request'
  | 'history'
  | 'clarityguard'
  | 'impact-simulator'
  | 'vault'
  | 'scope-drift';

