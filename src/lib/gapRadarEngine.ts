import type {
  DetectedGap,
  GapCategory,
  GapRadarSummary,
  GapSeverity,
} from '../types/gapRadar';
import type { ConflictDetectorSummary } from '../types/conflictDetector';
import type { StructuredExtractionResult } from '../types/request';

const DEADLINE_KEYWORDS = [
  'deadline',
  'timeline',
  'launch',
  'launch date',
  'schedule',
  'milestone',
  'q1',
  'q2',
  'q3',
  'q4',
  'month',
  'week',
  'by ',
  'target',
  'due',
  'due date',
  'delivery date',
  'completion date',
  'target date',
  'ship date',
  'go-live',
  'timeframe',
  'time frame',
];

const DEADLINE_DATE_PATTERNS: RegExp[] = [
  /\b(end\s+of\s+(?:the\s+)?(?:year|quarter|month|week))\b/i,
  /\b(by\s+(?:the\s+)?(?:end\s+of\s+)?(?:year|quarter|month|week|next\s+month))\b/i,
  /\b(in|within)\s+\d+\s+(?:day|week|month|year)s?\b/i,
  /\bby\s+(january|february|march|april|may|june|july|august|september|october|november|december)\b/i,
  /\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}(?:st|nd|rd|th)?\b/i,
  /\bas\s+soon\s+as\s+possible\b/i,
  /\bimmediately\b/i,
  /\bq[1-4]\b/i,
  /\b\d{4}\b/,
];

const BUDGET_KEYWORDS = [
  'budget',
  'budget ceiling',
  'cost',
  'cost ceiling',
  'price',
  'pricing',
  'pricing terms',
  'dollar',
  'usd',
  '$',
  'fee',
  'rate',
  'funded',
  'payment',
  'grant',
  'allocation',
  'funding',
  'investment',
  'expense',
  'expenses',
  'financial ceiling',
];

const BUDGET_AMOUNT_PATTERNS: RegExp[] = [
  /\$\s?\d[\d,]*(?:\.\d+)?/i,
  /\$\s?\d+k\b/i,
  /\b\d+k\s?(?:dollars|usd|budget)?\b/i,
  /\b(?:usd|eur|gbp|cad|aud)\s?\d/i,
  /\b\d+\s?(?:dollars|usd|euros|pounds)\b/i,
];

const TECHNICAL_KEYWORDS = [
  'stack',
  'framework',
  'database',
  'hosting',
  'cloud',
  'api',
  'server',
  'language',
  'platform',
  'aws',
  'azure',
  'react',
  'node',
  'python',
  'java',
  'postgres',
  'sql',
  'architecture',
  'infrastructure',
  'devops',
  'ci/cd',
  'deployment',
  'sdk',
  'library',
  'npm',
  'package',
  'frontend',
  'backend',
  'full-stack',
];

const DELIVERABLE_KEYWORDS = [
  'deliverable',
  'format',
  'export',
  'report',
  'artifact',
  'repository',
  'codebase',
  'documentation',
  'design',
  'wireframe',
  'output',
  'handoff',
  'final product',
  'source code',
  'application',
  'website',
  'mobile app',
  'desktop app',
];

const ACCEPTANCE_KEYWORDS = [
  'acceptance',
  'acceptance criteria',
  'criteria',
  'test',
  'verify',
  'pass',
  'quality',
  'kpi',
  'metric',
  'sla',
  'performance',
  'success criteria',
  'sign-off',
  'signoff',
  'approved by',
  'quality gate',
  'definition of done',
  'testing criteria',
  'validation',
];

const SCOPE_KEYWORDS = [
  'scope',
  'constraint',
  'exclude',
  'limit',
  'boundary',
  'phase',
  'v1',
  'version 1',
  'restriction',
  'out of scope',
  'excluded',
  'in scope',
  'included',
  'v2',
  'phase 2',
  'not include',
  'out-of-scope',
];

function containsAnyKeyword(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase();
  return keywords.some((kw) => lower.includes(kw));
}

function containsAnyPattern(text: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

function hasDeadlineIndicator(text: string): boolean {
  return (
    containsAnyKeyword(text, DEADLINE_KEYWORDS) ||
    containsAnyPattern(text, DEADLINE_DATE_PATTERNS)
  );
}

function hasBudgetIndicator(text: string): boolean {
  return (
    containsAnyKeyword(text, BUDGET_KEYWORDS) ||
    containsAnyPattern(text, BUDGET_AMOUNT_PATTERNS)
  );
}

const SEVERITY_BASE_SCORE: Record<GapSeverity, number> = {
  critical: 40,
  high: 30,
  medium: 20,
  low: 10,
};

const CATEGORY_RELEVANCE_SCORE: Record<GapCategory, number> = {
  deadline: 20,
  budget: 20,
  technical: 15,
  deliverable: 15,
  acceptance_criteria: 10,
  scope_constraint: 10,
  general: 5,
};

const GAP_CATEGORY_TO_CONFLICT_CATEGORIES: Record<
  GapCategory,
  string[]
> = {
  deadline: ['timeline'],
  budget: ['budget'],
  technical: ['technical'],
  deliverable: ['deliverable'],
  acceptance_criteria: [],
  scope_constraint: ['scope'],
  general: [],
};

export interface GapPriorityInput {
  gap: DetectedGap;
  conflictSummary?: ConflictDetectorSummary | null;
  extraction?: StructuredExtractionResult;
}

export function computeGapPriority(input: GapPriorityInput): number {
  const { gap, conflictSummary, extraction } = input;
  let score = 0;

  // Severity base (0-40)
  score += SEVERITY_BASE_SCORE[gap.severity];

  // Category relevance (0-20)
  score += CATEGORY_RELEVANCE_SCORE[gap.category];

  // Confidence boost (0-20) — only when available from extraction, never invented
  if (extraction) {
    const missingItem = extraction.missingInformation.find((mi) =>
      mi.description
        .toLowerCase()
        .includes(gap.description.toLowerCase().slice(0, 20))
    );
    if (missingItem?.confidence === 'high') {
      score += 20;
    } else if (missingItem?.confidence === 'medium') {
      score += 10;
    } else if (missingItem?.confidence === 'low') {
      score += 5;
    }
  }

  // Conflict cross-reference boost (0-20)
  if (conflictSummary) {
    const relatedConflictCategories =
      GAP_CATEGORY_TO_CONFLICT_CATEGORIES[gap.category];
    const hasRelatedConflict = conflictSummary.conflicts.some((c) =>
      relatedConflictCategories.includes(c.category)
    );
    if (hasRelatedConflict) {
      score += 20;
    }
  }

  return Math.min(100, score);
}

export function analyzeProjectGaps(
  extraction: StructuredExtractionResult,
  originalRequest: string,
  additionalContext?: string,
  conflictSummary?: ConflictDetectorSummary | null
): GapRadarSummary {
  const combinedText = `${originalRequest}\n${additionalContext ?? ''}`;
  const gaps: DetectedGap[] = [];
  let gapCounter = 1;

  // 1. Check Deadline / Timeline
  const hasDeadline = hasDeadlineIndicator(combinedText);
  if (!hasDeadline) {
    gaps.push({
      id: `GAP-RADAR-${String(gapCounter++).padStart(2, '0')}`,
      category: 'deadline',
      severity: 'critical',
      title: 'Missing Project Timeline & Launch Deadline',
      description: 'The brief does not specify a target launch date, schedule milestones, or completion deadline.',
      impactRationale: 'Without a concrete deadline, project scoping, milestone gating, and resource planning become unconstrained and prone to delays.',
      clarificationQuestions: [
        'What is the target launch date or hard deadline for this project?',
        'Are there intermediate milestones or phase rollout dates?',
      ],
      sourceContext: 'Scanned original request and additional context.',
    });
  }

  // 2. Check Budget / Pricing
  const hasBudget = hasBudgetIndicator(combinedText);
  if (!hasBudget) {
    gaps.push({
      id: `GAP-RADAR-${String(gapCounter++).padStart(2, '0')}`,
      category: 'budget',
      severity: 'critical',
      title: 'Missing Budget & Cost Constraints',
      description: 'No budget ceiling, cost estimate, or pricing terms are mentioned in the project brief.',
      impactRationale: 'Executing without financial parameters risks scope creep, unanticipated operational expenses, and mismatched client expectations.',
      clarificationQuestions: [
        'What is the allocated budget or financial ceiling for this project?',
        'Is the budget fixed-bid or time-and-materials?',
      ],
      sourceContext: 'Scanned original request and additional context.',
    });
  }

  // 3. Check Technical Requirements
  const hasTechnical = containsAnyKeyword(combinedText, TECHNICAL_KEYWORDS);
  if (!hasTechnical) {
    gaps.push({
      id: `GAP-RADAR-${String(gapCounter++).padStart(2, '0')}`,
      category: 'technical',
      severity: 'high',
      title: 'Unspecified Technical Stack & Hosting Infrastructure',
      description: 'The brief lacks technical architecture preferences, preferred frameworks, database requirements, or hosting infrastructure.',
      impactRationale: 'Choosing technology stacks without client guidelines can lead to maintenance friction, compliance violations, or integration incompatibility.',
      clarificationQuestions: [
        'Do you have a required technology stack, cloud provider, or database preference?',
        'Are there existing systems or legacy APIs this solution must integrate with?',
      ],
      sourceContext: 'Scanned original request and additional context.',
    });
  }

  // 4. Check Deliverables
  const hasDeliverables =
    extraction.deliverables.length > 0 ||
    containsAnyKeyword(combinedText, DELIVERABLE_KEYWORDS);
  if (!hasDeliverables) {
    gaps.push({
      id: `GAP-RADAR-${String(gapCounter++).padStart(2, '0')}`,
      category: 'deliverable',
      severity: 'high',
      title: 'Unclear Tangible Deliverables & Artifact Formats',
      description: 'Specific output artifacts, source code repositories, design files, or operational handoff formats are not defined.',
      impactRationale: 'Ambiguous deliverables lead to disputes over whether project completion criteria have been successfully met.',
      clarificationQuestions: [
        'What specific deliverables do you expect upon project completion (e.g., source code repository, hosted app, technical documentation)?',
        'Who will own the intellectual property and deployment credentials?',
      ],
      sourceContext: 'Extracted deliverables count: ' + extraction.deliverables.length,
    });
  }

  // 5. Check Acceptance Criteria
  const hasAcceptance = containsAnyKeyword(combinedText, ACCEPTANCE_KEYWORDS);
  if (!hasAcceptance) {
    gaps.push({
      id: `GAP-RADAR-${String(gapCounter++).padStart(2, '0')}`,
      category: 'acceptance_criteria',
      severity: 'medium',
      title: 'Missing Acceptance Criteria & Quality Metrics',
      description: 'The brief does not outline how success or quality will be evaluated and tested prior to sign-off.',
      impactRationale: 'Without explicit acceptance criteria, stakeholder sign-off is subjective and prone to endless revision cycles.',
      clarificationQuestions: [
        'What exact tests or conditions must be satisfied for you to sign off on a feature?',
        'Are there performance, accessibility (e.g., WCAG), or security compliance standards to meet?',
      ],
      sourceContext: 'Scanned original request and additional context.',
    });
  }

  // 6. Check Scope Constraints & Boundaries
  const hasScope =
    extraction.constraints.length > 0 ||
    containsAnyKeyword(combinedText, SCOPE_KEYWORDS);
  if (!hasScope) {
    gaps.push({
      id: `GAP-RADAR-${String(gapCounter++).padStart(2, '0')}`,
      category: 'scope_constraint',
      severity: 'medium',
      title: 'Unspecified Scope Boundaries & Out-of-Scope Exclusions',
      description: 'Phase 1 scope boundaries, version 1 limits, and explicit out-of-scope exclusions are not defined.',
      impactRationale: 'Undefined boundaries encourage scope creep where nice-to-have features derail core delivery schedules.',
      clarificationQuestions: [
        'What features or capabilities are explicitly out of scope for the initial release?',
        'Are there user roles or edge cases deferred to Phase 2?',
      ],
      sourceContext: 'Extracted constraints count: ' + extraction.constraints.length,
    });
  }

  // 7. Incorporate any existing missingInformation items from Phase 3 extraction
  for (const gapItem of extraction.missingInformation) {
    // Avoid duplicate if similar title exists
    const exists = gaps.some((g) =>
      g.description.toLowerCase().includes(gapItem.description.toLowerCase().slice(0, 15))
    );
    if (!exists) {
      gaps.push({
        id: `GAP-EXT-${gapItem.id}`,
        category: 'general',
        severity: 'medium',
        title: `Extracted Gap: ${gapItem.id}`,
        description: gapItem.description,
        impactRationale: 'Identified by ClarityGuard 360 extraction engine as a missing requirement or unspecified assumption in the client brief.',
        clarificationQuestions: [
          `Can you provide more details regarding: "${gapItem.description}"?`,
        ],
        sourceContext: `Extracted from item ${gapItem.id}`,
      });
    }
  }

  // Compute and attach priority scores to each gap
  for (const gap of gaps) {
    gap.priorityScore = computeGapPriority({
      gap,
      conflictSummary,
      extraction,
    });
  }

  const criticalCount = gaps.filter((g) => g.severity === 'critical').length;
  const highCount = gaps.filter((g) => g.severity === 'high').length;
  const mediumCount = gaps.filter((g) => g.severity === 'medium').length;
  const lowCount = gaps.filter((g) => g.severity === 'low').length;

  return {
    totalGaps: gaps.length,
    criticalCount,
    highCount,
    mediumCount,
    lowCount,
    gaps,
  };
}
