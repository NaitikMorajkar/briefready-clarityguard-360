import { z } from 'zod';

export type ScopeDriftChangeType =
  | 'new_requirement'
  | 'removed_requirement'
  | 'modified_requirement'
  | 'increased_deliverables'
  | 'changed_deadline'
  | 'changed_budget'
  | 'changed_technical_expectation'
  | 'changed_responsibility'
  | 'changed_acceptance_criterion';

export const SCOPE_DRIFT_CHANGE_TYPES: ScopeDriftChangeType[] = [
  'new_requirement',
  'removed_requirement',
  'modified_requirement',
  'increased_deliverables',
  'changed_deadline',
  'changed_budget',
  'changed_technical_expectation',
  'changed_responsibility',
  'changed_acceptance_criterion',
];

export const SCOPE_DRIFT_CHANGE_LABELS: Record<ScopeDriftChangeType, string> = {
  new_requirement: 'New Requirement',
  removed_requirement: 'Removed Requirement',
  modified_requirement: 'Modified Requirement',
  increased_deliverables: 'Increased Deliverables',
  changed_deadline: 'Changed Deadline',
  changed_budget: 'Changed Budget',
  changed_technical_expectation: 'Changed Technical Expectation',
  changed_responsibility: 'Changed Responsibility',
  changed_acceptance_criterion: 'Changed Acceptance Criterion',
};

export type ScopeDriftStatus = 'review' | 'accepted' | 'rejected' | 'clarification';

export const SCOPE_DRIFT_STATUSES: ScopeDriftStatus[] = [
  'review',
  'accepted',
  'rejected',
  'clarification',
];

export const SCOPE_DRIFT_STATUS_LABELS: Record<ScopeDriftStatus, string> = {
  review: 'Needs Review',
  accepted: 'Accepted',
  rejected: 'Rejected',
  clarification: 'Clarification Requested',
};

export const SCOPE_DRIFT_STATUS_COLORS: Record<ScopeDriftStatus, string> = {
  review: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
  accepted: 'border-teal-500/40 bg-teal-500/15 text-teal-200',
  rejected: 'border-red-500/40 bg-red-500/15 text-red-200',
  clarification: 'border-purple-500/40 bg-purple-500/15 text-purple-200',
};

export type ScopeDriftEvidenceConfidence = 'high' | 'medium' | 'low' | 'insufficient';

export const SCOPE_DRIFT_EVIDENCE_COLORS: Record<ScopeDriftEvidenceConfidence, string> = {
  high: 'border-teal-500/40 bg-teal-500/15 text-teal-200',
  medium: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
  low: 'border-red-500/40 bg-red-500/15 text-red-200',
  insufficient: 'border-slate-700 bg-slate-800 text-slate-300',
};

export interface ScopeDriftEvidenceItem {
  originalQuote: string | null;
  originalSource: 'original_request' | 'additional_context' | null;
  newStatement: string | null;
  matchedRequirementId: string | null;
  requirementCategory: string | null;
  verificationStatus: 'verified' | 'unverified' | 'not_applicable';
  confidence: ScopeDriftEvidenceConfidence;
  reasoning: string;
}

export interface ScopeDriftChange {
  id: string;
  changeType: ScopeDriftChangeType;
  status: ScopeDriftStatus;
  originalValue: string | null;
  newValue: string | null;
  description: string;
  evidence: ScopeDriftEvidenceItem;
  clarificationQuestion: string | null;
  linkedImpactScenarioId: string | null;
  createdAt: string;
}

export interface ScopeDriftResult {
  requestId: string;
  projectName: string;
  originalBaselineRequest: string;
  newClientRequest: string;
  changes: ScopeDriftChange[];
  summary: ScopeDriftSummary;
  generatedAt: string;
}

export interface ScopeDriftSummary {
  totalChanges: number;
  newCount: number;
  modifiedCount: number;
  removedCount: number;
  needsReviewCount: number;
  acceptedCount: number;
  rejectedCount: number;
  clarificationCount: number;
  hasScopeExpansion: boolean;
  overallClassification: 'no_drift' | 'minor_drift' | 'significant_drift' | 'insufficient_evidence';
}

export interface ScopeDriftEngineInput {
  requestId: string;
  projectName: string;
  originalBaselineRequest: string;
  originalExtraction: import('../types/request').StructuredExtractionResult | null;
  newClientRequest: string;
}

export interface ScopeDriftReviewDecision {
  changeId: string;
  decision: ScopeDriftStatus;
  clarificationQuestion?: string | null;
}

export function isValidChangeType(value: string): value is ScopeDriftChangeType {
  return SCOPE_DRIFT_CHANGE_TYPES.includes(value as ScopeDriftChangeType);
}

export function formatChangeTypeLabel(changeType: ScopeDriftChangeType): string {
  return SCOPE_DRIFT_CHANGE_LABELS[changeType];
}

export function formatStatusLabel(status: ScopeDriftStatus): string {
  return SCOPE_DRIFT_STATUS_LABELS[status];
}

export function formatStatusColor(status: ScopeDriftStatus): string {
  return SCOPE_DRIFT_STATUS_COLORS[status];
}

export function formatEvidenceColor(confidence: ScopeDriftEvidenceConfidence): string {
  return SCOPE_DRIFT_EVIDENCE_COLORS[confidence];
}

export const scopeDriftChangeSchema = z.object({
  id: z.string().min(1),
  changeType: z.enum(SCOPE_DRIFT_CHANGE_TYPES),
  status: z.enum(SCOPE_DRIFT_STATUSES),
  originalValue: z.string().nullable(),
  newValue: z.string().nullable(),
  description: z.string().min(1),
  evidence: z.object({
    originalQuote: z.string().nullable(),
    originalSource: z
      .enum(['original_request', 'additional_context'])
      .nullable(),
    newStatement: z.string().nullable(),
    matchedRequirementId: z.string().nullable(),
    requirementCategory: z.string().nullable(),
    verificationStatus: z.enum(['verified', 'unverified', 'not_applicable']),
    confidence: z.enum(['high', 'medium', 'low', 'insufficient']),
    reasoning: z.string().min(1),
  }),
  clarificationQuestion: z.string().nullable(),
  linkedImpactScenarioId: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export type ScopeDriftChangeTyped = z.infer<typeof scopeDriftChangeSchema>;

export const scopeDriftResultSchema = z.object({
  requestId: z.string().min(1),
  projectName: z.string().min(1),
  originalBaselineRequest: z.string().min(1),
  newClientRequest: z.string().min(1),
  changes: z.array(scopeDriftChangeSchema),
  summary: z.object({
    totalChanges: z.number().int().nonnegative(),
    newCount: z.number().int().nonnegative(),
    modifiedCount: z.number().int().nonnegative(),
    removedCount: z.number().int().nonnegative(),
    needsReviewCount: z.number().int().nonnegative(),
    acceptedCount: z.number().int().nonnegative(),
    rejectedCount: z.number().int().nonnegative(),
    clarificationCount: z.number().int().nonnegative(),
    hasScopeExpansion: z.boolean(),
    overallClassification: z.enum(['no_drift', 'minor_drift', 'significant_drift', 'insufficient_evidence']),
  }),
  generatedAt: z.string().datetime(),
});

export type ScopeDriftResultTyped = z.infer<typeof scopeDriftResultSchema>;
