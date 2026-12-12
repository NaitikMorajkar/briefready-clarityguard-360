import { z } from 'zod';

export const CONFLICT_SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export const conflictSeveritySchema = z.enum(CONFLICT_SEVERITIES);
export type ConflictSeverity = z.infer<typeof conflictSeveritySchema>;

export const CONFLICT_CATEGORIES = [
  'timeline',
  'budget',
  'scope',
  'technical',
  'deliverable',
  'performance',
  'general',
] as const;
export const conflictCategorySchema = z.enum(CONFLICT_CATEGORIES);
export type ConflictCategory = z.infer<typeof conflictCategorySchema>;

export const detectedConflictSchema = z.object({
  id: z.string().min(1),
  category: conflictCategorySchema,
  severity: conflictSeveritySchema,
  title: z.string().min(1),
  firstStatement: z.string().min(1),
  secondStatement: z.string().min(1),
  sourceReferences: z.array(z.string()).optional(),
  explanation: z.string().min(1),
  potentialImpact: z.string().min(1),
  clarificationQuestion: z.string().min(1),
});

export type DetectedConflict = z.infer<typeof detectedConflictSchema>;

export const conflictDetectorSummarySchema = z.object({
  totalConflicts: z.number().int().nonnegative(),
  criticalCount: z.number().int().nonnegative(),
  highCount: z.number().int().nonnegative(),
  mediumCount: z.number().int().nonnegative(),
  lowCount: z.number().int().nonnegative(),
  conflicts: z.array(detectedConflictSchema),
});

export type ConflictDetectorSummary = z.infer<typeof conflictDetectorSummarySchema>;
