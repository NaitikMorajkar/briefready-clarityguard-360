import { z } from 'zod';
import { sourceTypeSchema } from '../../shared/extraction';

export const SCOPE_CLASSIFICATIONS = [
  'in_scope',
  'out_of_scope',
  'needs_clarification',
  'scope_creep_risk',
] as const;

export const scopeClassificationSchema = z.enum(SCOPE_CLASSIFICATIONS);
export type ScopeClassification = z.infer<typeof scopeClassificationSchema>;

export const SCOPE_SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export const scopeSeveritySchema = z.enum(SCOPE_SEVERITIES);
export type ScopeSeverity = z.infer<typeof scopeSeveritySchema>;

export const scopeItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  classification: scopeClassificationSchema,
  severity: scopeSeveritySchema,
  sourceQuote: z.string().nullable(),
  sourceType: sourceTypeSchema,
  explanation: z.string().min(1),
  potentialImpact: z.string().min(1),
  recommendedAction: z.string().min(1),
});

export type ScopeItem = z.infer<typeof scopeItemSchema>;

export const scopeGuardSummarySchema = z.object({
  totalItems: z.number().int().nonnegative(),
  inScopeCount: z.number().int().nonnegative(),
  outOfScopeCount: z.number().int().nonnegative(),
  needsClarificationCount: z.number().int().nonnegative(),
  scopeCreepRiskCount: z.number().int().nonnegative(),
  items: z.array(scopeItemSchema),
});

export type ScopeGuardSummary = z.infer<typeof scopeGuardSummarySchema>;
