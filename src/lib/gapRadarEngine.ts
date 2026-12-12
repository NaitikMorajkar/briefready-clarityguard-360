import type {
  DetectedGap,
  GapCategory,
  GapRadarSummary,
  GapSeverity,
} from '../types/gapRadar';
import type { StructuredExtractionResult } from '../types/request';

const DEADLINE_KEYWORDS = [
  'deadline',
  'timeline',
  'launch',
  'date',
  'schedule',
  'milestone',
  'q1',
  'q2',
  'q3',
  'q4',
  '2025',
  '2026',
  '2027',
  'month',
  'week',
  'by ',
  'target',
];

const BUDGET_KEYWORDS = [
  'budget',
  'cost',
  'price',
  'pricing',
  'dollar',
  'usd',
  '$',
  'fee',
  'rate',
  'funded',
  'payment',
  'grant',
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
];

const ACCEPTANCE_KEYWORDS = [
  'acceptance',
  'criteria',
  'test',
  'verify',
  'pass',
  'quality',
  'kpi',
  'metric',
  'sla',
  'performance',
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
];

function containsAnyKeyword(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase();
  return keywords.some((kw) => lower.includes(kw));
}

export function analyzeProjectGaps(
  extraction: StructuredExtractionResult,
  originalRequest: string,
  additionalContext?: string
): GapRadarSummary {
  const combinedText = `${originalRequest}\n${additionalContext ?? ''}`;
  const gaps: DetectedGap[] = [];
  let gapCounter = 1;

  // 1. Check Deadline / Timeline
  const hasDeadline = containsAnyKeyword(combinedText, DEADLINE_KEYWORDS);
  if (!hasDeadline) {
    gaps.push({
      id: `GAP-RADAR-${String(gapCounter++).padStart(2, '0')}`,
      category: 'deadline',
      severity: 'critical',
      title: 'Missing Project Timeline & Launch Deadline',
      description: 'The brief does not specify a target launch date, schedule milestones, or completion deadline.',
      impactRationale: 'Without a concrete deadline, project scoping, milestone gating, and resource planning become unconstrained and prone to delays.',
      clarificationQuestions: [
        'What is the target target launch date or hard deadline for this project?',
        'Are there intermediate milestones or phase rollout dates?',
      ],
      sourceContext: 'Scanned original request and additional context.',
    });
  }

  // 2. Check Budget / Pricing
  const hasBudget = containsAnyKeyword(combinedText, BUDGET_KEYWORDS);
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
