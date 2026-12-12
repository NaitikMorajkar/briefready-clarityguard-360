import { z } from 'zod';

export const APPROVAL_STATUSES = [
  'pending_review',
  'changes_requested',
  'approved',
  'rejected',
] as const;

export const approvalStatusSchema = z.enum(APPROVAL_STATUSES);
export type ApprovalStatus = z.infer<typeof approvalStatusSchema>;

export const signOffRecordSchema = z.object({
  id: z.string().min(1),
  requestId: z.string().min(1),
  projectName: z.string().min(1),
  clientName: z.string().default(''),
  status: approvalStatusSchema,
  reviewerName: z.string().default(''),
  reviewerRole: z.string().default(''),
  signature: z.string().default('').optional(),
  approvalDate: z.string().datetime(),
  comments: z.string().default(''),
  reportVersion: z.string().min(1).default('v1.0.0'),
  resolvedClarificationIds: z.array(z.string()).default([]),
  reviewedRequirementIds: z.array(z.string()).default([]).optional(),
  acceptedScopeItemIds: z.array(z.string()).default([]).optional(),
  rejectedScopeItemIds: z.array(z.string()).default([]).optional(),
  disclaimer: z.string().default(
    'This sign-off record is an application-recorded approval workflow for project clarity and alignment, not a legally verified digital signature certificate under electronic transactions statutes.'
  ),
});

export type SignOffRecord = z.infer<typeof signOffRecordSchema>;

export const READINESS_LEVELS = ['blocked', 'caution', 'ready'] as const;
export const readinessLevelSchema = z.enum(READINESS_LEVELS);
export type ReadinessLevel = z.infer<typeof readinessLevelSchema>;

export const projectReadinessSummarySchema = z.object({
  totalExtractedRequirements: z.number().int().nonnegative(),
  confirmedRequirementsCount: z.number().int().nonnegative(),
  inferredSuggestionsCount: z.number().int().nonnegative(),
  criticalGapsCount: z.number().int().nonnegative(),
  highGapsCount: z.number().int().nonnegative(),
  mediumGapsCount: z.number().int().nonnegative(),
  lowGapsCount: z.number().int().nonnegative(),
  unresolvedConflictsCount: z.number().int().nonnegative(),
  scopeCreepRisksCount: z.number().int().nonnegative(),
  explicitExclusionsCount: z.number().int().nonnegative(),
  totalClarificationQuestions: z.number().int().nonnegative(),
  resolvedClarificationQuestions: z.number().int().nonnegative(),
  outstandingClarificationsCount: z.number().int().nonnegative(),
  approvalStatus: approvalStatusSchema,
  readinessScore: z.number().min(0).max(100),
  readinessLevel: readinessLevelSchema,
  readinessReasons: z.array(z.string()),
  canSignOff: z.boolean(),
});

export type ProjectReadinessSummary = z.infer<typeof projectReadinessSummarySchema>;
