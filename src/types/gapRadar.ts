import { z } from 'zod';

export const GAP_SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export const gapSeveritySchema = z.enum(GAP_SEVERITIES);
export type GapSeverity = z.infer<typeof gapSeveritySchema>;

export const GAP_CATEGORIES = [
  'deadline',
  'budget',
  'technical',
  'deliverable',
  'acceptance_criteria',
  'scope_constraint',
  'general',
] as const;
export const gapCategorySchema = z.enum(GAP_CATEGORIES);
export type GapCategory = z.infer<typeof gapCategorySchema>;

export const detectedGapSchema = z.object({
  id: z.string().min(1),
  category: gapCategorySchema,
  severity: gapSeveritySchema,
  title: z.string().min(1),
  description: z.string().min(1),
  impactRationale: z.string().min(1),
  clarificationQuestions: z.array(z.string().min(1)),
  sourceContext: z.string().optional(),
  priorityScore: z.number().int().min(0).max(100).optional(),
});

export type DetectedGap = z.infer<typeof detectedGapSchema>;

export const gapRadarSummarySchema = z.object({
  totalGaps: z.number().int().nonnegative(),
  criticalCount: z.number().int().nonnegative(),
  highCount: z.number().int().nonnegative(),
  mediumCount: z.number().int().nonnegative(),
  lowCount: z.number().int().nonnegative(),
  gaps: z.array(detectedGapSchema),
});

export type GapRadarSummary = z.infer<typeof gapRadarSummarySchema>;
