import type {
  DetectedConflict,
  ConflictSeverity,
  ConflictCategory,
} from './conflictDetector';
import type { DetectedGap, GapCategory, GapSeverity } from './gapRadar';
import type { ScopeItem, ScopeClassification, ScopeSeverity } from './scopeGuard';
import type {
  ExtractionCategory,
  ExtractedItem,
  SourceType,
  StructuredExtractionResult,
} from './request';

export type ChangeType =
  | 'modify_requirement'
  | 'remove_requirement'
  | 'add_requirement'
  | 'change_deadline'
  | 'change_budget'
  | 'change_deliverable'
  | 'change_acceptance_criterion';

export const CHANGE_TYPES: ChangeType[] = [
  'modify_requirement',
  'remove_requirement',
  'add_requirement',
  'change_deadline',
  'change_budget',
  'change_deliverable',
  'change_acceptance_criterion',
];

export const CHANGE_TYPE_LABELS: Record<ChangeType, string> = {
  modify_requirement: 'Modify Requirement',
  remove_requirement: 'Remove Requirement',
  add_requirement: 'Add New Requirement',
  change_deadline: 'Change Deadline',
  change_budget: 'Change Budget',
  change_deliverable: 'Change Deliverable',
  change_acceptance_criterion: 'Change Acceptance Criterion',
};

export type ImpactCategory = 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN';

export const IMPACT_CATEGORY_LABELS: Record<ImpactCategory, string> = {
  LOW: 'Low — Limited documented impact',
  MEDIUM: 'Medium — Related requirements may be affected',
  HIGH: 'High — Important project conditions may be affected',
  UNKNOWN: 'Unknown — Insufficient evidence to determine impact',
};

export const IMPACT_CATEGORY_COLORS: Record<ImpactCategory, string> = {
  LOW: 'border-teal-500/40 bg-teal-500/15 text-teal-200',
  MEDIUM: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
  HIGH: 'border-red-500/40 bg-red-500/15 text-red-200',
  UNKNOWN: 'border-slate-500/40 bg-slate-500/15 text-slate-200',
};

export type VerificationStatus = 'verified' | 'unverified' | 'not_applicable';

export interface ImpactEvidence {
  changeType: ChangeType;
  originalRequirement: ExtractedItem | null;
  proposedChange: string;
  relatedRequirement: ExtractedItem | null;
  relationshipReason: string | null;
  evidenceSource: SourceType | null;
  verificationStatus: VerificationStatus;
  impactCategory: ImpactCategory;
  reasoning: string;
  affectedDeliverables: ExtractedItem[];
  referencedConflicts: DetectedConflict[];
  referencedGaps: DetectedGap[];
  referencedScopeItems: ScopeItem[];
  clarificationQuestion: string | null;
}

export interface ImpactAnalysisResult {
  requestId: string;
  changeType: ChangeType;
  impacts: ImpactEvidence[];
  overallCategory: ImpactCategory;
  summary: string;
  generatedAt: string;
}

export interface ScenarioChange {
  id: string;
  changeType: ChangeType;
  requirementId: string | null;
  originalValue: string | null;
  proposedValue: string;
  category: ExtractionCategory | null;
  description: string;
}

export interface ProjectScenario {
  id: string;
  name: string;
  originalExtraction: StructuredExtractionResult;
  changes: ScenarioChange[];
  createdAt: string;
  isApproved: boolean;
}

export interface RequirementImpactEngineInput {
  extraction: StructuredExtractionResult;
  originalRequest: string;
  additionalContext?: string;
  conflictSummary?: { conflicts: DetectedConflict[] } | null;
  gapSummary?: { gaps: DetectedGap[] } | null;
  scopeSummary?: { items: ScopeItem[] } | null;
}

export interface ChangeProposal {
  changeType: ChangeType;
  requirementId: string | null;
  originalValue: string | null;
  proposedValue: string;
  category: ExtractionCategory | null;
  description: string;
}

export function isValidChangeType(value: string): value is ChangeType {
  return CHANGE_TYPES.includes(value as ChangeType);
}

export function formatChangeTypeLabel(changeType: ChangeType): string {
  return CHANGE_TYPE_LABELS[changeType];
}

export function formatImpactCategoryLabel(impactCategory: ImpactCategory): string {
  return IMPACT_CATEGORY_LABELS[impactCategory];
}

export function formatImpactCategoryColor(impactCategory: ImpactCategory): string {
  return IMPACT_CATEGORY_COLORS[impactCategory];
}

export function getAllExtractionItemsByCategory(
  extraction: StructuredExtractionResult
): Map<ExtractionCategory, ExtractedItem[]> {
  const map = new Map<ExtractionCategory, ExtractedItem[]>();
  map.set('functional_requirement', extraction.functionalRequirements);
  map.set('non_functional_requirement', extraction.nonFunctionalRequirements);
  map.set('deliverable', extraction.deliverables);
  map.set('constraint', extraction.constraints);
  map.set('ambiguous_statement', extraction.ambiguousStatements);
  map.set('missing_information', extraction.missingInformation);
  return map;
}

export function findItemById(
  extraction: StructuredExtractionResult,
  itemId: string
): ExtractedItem | null {
  const allItems = [
    ...extraction.functionalRequirements,
    ...extraction.nonFunctionalRequirements,
    ...extraction.deliverables,
    ...extraction.constraints,
    ...extraction.ambiguousStatements,
    ...extraction.missingInformation,
  ];
  return allItems.find((item) => item.id === itemId) ?? null;
}
