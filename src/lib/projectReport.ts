import type {
  ExtractedItem,
  ProjectRequest,
  StructuredExtractionResult,
} from '../types/request';
import type { GapRadarSummary } from '../types/gapRadar';
import type { ConflictDetectorSummary } from '../types/conflictDetector';
import type { ScopeGuardSummary } from '../types/scopeGuard';
import type {
  ApprovalStatus,
  ProjectReadinessSummary,
  ReadinessLevel,
  SignOffRecord,
} from '../types/signOff';
import type {
  ComprehensiveProjectReport,
  UnifiedClarificationItem,
} from '../types/report';
import { isConfirmedEvidenceItem } from './extractionWorkflow';

export const REPORT_VERSION = 'v1.0.0';
export const REPORT_DISCLAIMER =
  'This BriefReady (ClarityGuard 360) report is generated deterministically from verified client brief evidence and algorithmic analysis. Extracted items and inferred suggestions are strictly separated. This sign-off workflow documents alignment between client and engineering teams and does not constitute a legally binding electronic signature certificate under statutory signature acts.';

export function extractUnifiedClarificationQuestions(
  gapSummary: GapRadarSummary,
  conflictSummary: ConflictDetectorSummary,
  scopeSummary: ScopeGuardSummary,
  resolvedClarificationIds: string[] = []
): UnifiedClarificationItem[] {
  const items: UnifiedClarificationItem[] = [];
  const resolvedSet = new Set(resolvedClarificationIds);

  // 1. Gaps from Gap Radar
  for (const gap of gapSummary.gaps) {
    items.push({
      id: gap.id,
      sourceEngine: 'gap_radar',
      category: `${gap.category.toUpperCase()} GAP`,
      question: gap.clarificationQuestions[0] || gap.title,
      severity: gap.severity,
      resolved: resolvedSet.has(gap.id),
      notes: gap.impactRationale,
    });
  }

  // 2. Conflicts from Conflict Detector
  for (const conflict of conflictSummary.conflicts) {
    items.push({
      id: conflict.id,
      sourceEngine: 'conflict_detector',
      category: `${conflict.category.toUpperCase()} CONFLICT`,
      question: conflict.clarificationQuestion,
      severity: conflict.severity,
      resolved: resolvedSet.has(conflict.id),
      notes: conflict.explanation,
    });
  }

  // 3. Ambiguities & Scope Creep from Scope Guard
  for (const scopeItem of scopeSummary.items) {
    if (
      scopeItem.classification === 'needs_clarification' ||
      scopeItem.classification === 'scope_creep_risk'
    ) {
      items.push({
        id: scopeItem.id,
        sourceEngine: 'scope_guard',
        category:
          scopeItem.classification === 'scope_creep_risk'
            ? 'SCOPE CREEP RISK'
            : 'AMBIGUOUS SCOPE',
        question: scopeItem.recommendedAction,
        severity: scopeItem.severity,
        resolved: resolvedSet.has(scopeItem.id),
        notes: scopeItem.explanation,
      });
    }
  }

  return items;
}

export function computeProjectReadiness(
  extraction: StructuredExtractionResult,
  gapSummary: GapRadarSummary,
  conflictSummary: ConflictDetectorSummary,
  scopeSummary: ScopeGuardSummary,
  signOffRecord?: SignOffRecord | null
): ProjectReadinessSummary {
  const allExtracted: ExtractedItem[] = [
    ...extraction.functionalRequirements,
    ...extraction.nonFunctionalRequirements,
    ...extraction.deliverables,
    ...extraction.constraints,
    ...extraction.ambiguousStatements,
    ...extraction.missingInformation,
  ];

  const confirmedCount = allExtracted.filter(isConfirmedEvidenceItem).length;
  const inferredCount = allExtracted.filter(
    (item) => item.epistemicStatus === 'inferred'
  ).length;

  const criticalGapsCount = gapSummary.criticalCount;
  const highGapsCount = gapSummary.highCount;
  const mediumGapsCount = gapSummary.mediumCount;
  const lowGapsCount = gapSummary.lowCount;

  const unresolvedConflictsCount = conflictSummary.totalConflicts;
  const scopeCreepRisksCount = scopeSummary.scopeCreepRiskCount;
  const explicitExclusionsCount = scopeSummary.outOfScopeCount;

  const resolvedIds = signOffRecord?.resolvedClarificationIds ?? [];
  const clarificationQuestions = extractUnifiedClarificationQuestions(
    gapSummary,
    conflictSummary,
    scopeSummary,
    resolvedIds
  );

  const totalClarificationQuestions = clarificationQuestions.length;
  const resolvedClarificationQuestions = clarificationQuestions.filter(
    (q) => q.resolved
  ).length;
  const outstandingClarificationsCount =
    totalClarificationQuestions - resolvedClarificationQuestions;

  const approvalStatus: ApprovalStatus =
    signOffRecord?.status ?? 'pending_review';

  // Compute readiness score (0-100)
  let score = 100;
  score -= criticalGapsCount * 25;
  score -= unresolvedConflictsCount * 25;
  score -= highGapsCount * 12;
  score -= scopeCreepRisksCount * 8;
  score -= mediumGapsCount * 4;
  score -= lowGapsCount * 2;

  // Add credit for resolved clarification questions
  if (totalClarificationQuestions > 0) {
    const resolutionRatio =
      resolvedClarificationQuestions / totalClarificationQuestions;
    score += Math.round(resolutionRatio * 15);
  }

  // Bonus for approval if not blocked
  if (approvalStatus === 'approved' && criticalGapsCount === 0 && unresolvedConflictsCount === 0) {
    score += 10;
  }

  const readinessScore = Math.max(0, Math.min(100, score));

  // Determine readiness level
  const reasons: string[] = [];
  let readinessLevel: ReadinessLevel = 'ready';

  if (criticalGapsCount > 0) {
    reasons.push(
      `${criticalGapsCount} critical gap${criticalGapsCount === 1 ? '' : 's'} identified (e.g. missing timeline or budget).`
    );
  }

  if (unresolvedConflictsCount > 0) {
    reasons.push(
      `${unresolvedConflictsCount} contradictory statement${unresolvedConflictsCount === 1 ? '' : 's'} detected in client brief.`
    );
  }

  if (approvalStatus === 'changes_requested') {
    reasons.push('Stakeholder review has marked changes requested.');
  }

  if (criticalGapsCount > 0 || unresolvedConflictsCount > 0 || approvalStatus === 'changes_requested') {
    readinessLevel = 'blocked';
  } else if (
    highGapsCount > 0 ||
    scopeCreepRisksCount > 0 ||
    approvalStatus !== 'approved' ||
    outstandingClarificationsCount > 0
  ) {
    readinessLevel = 'caution';
    if (highGapsCount > 0) {
      reasons.push(
        `${highGapsCount} high-severity gap${highGapsCount === 1 ? '' : 's'} require client definition.`
      );
    }
    if (scopeCreepRisksCount > 0) {
      reasons.push(
        `${scopeCreepRisksCount} open-ended scope creep risk${scopeCreepRisksCount === 1 ? '' : 's'} flagged.`
      );
    }
    if (approvalStatus === 'pending_review') {
      reasons.push('Client review and sign-off approval is still pending.');
    }
  }

  if (readinessLevel === 'ready') {
    reasons.push('All critical boundaries verified, no unresolved contradictions, and formal approval recorded.');
  }

  const canSignOff = true;

  return {
    totalExtractedRequirements: allExtracted.length,
    confirmedRequirementsCount: confirmedCount,
    inferredSuggestionsCount: inferredCount,
    criticalGapsCount,
    highGapsCount,
    mediumGapsCount,
    lowGapsCount,
    unresolvedConflictsCount,
    scopeCreepRisksCount,
    explicitExclusionsCount,
    totalClarificationQuestions,
    resolvedClarificationQuestions,
    outstandingClarificationsCount,
    approvalStatus,
    readinessScore,
    readinessLevel,
    readinessReasons: reasons,
    canSignOff,
  };
}

export function compileComprehensiveProjectReport(
  request: ProjectRequest,
  extraction: StructuredExtractionResult,
  gapSummary: GapRadarSummary,
  conflictSummary: ConflictDetectorSummary,
  scopeSummary: ScopeGuardSummary,
  signOffRecord?: SignOffRecord | null
): ComprehensiveProjectReport {
  const allExtracted: ExtractedItem[] = [
    ...extraction.functionalRequirements,
    ...extraction.nonFunctionalRequirements,
    ...extraction.deliverables,
    ...extraction.constraints,
    ...extraction.ambiguousStatements,
    ...extraction.missingInformation,
  ];

  const confirmedRequirements = allExtracted.filter(isConfirmedEvidenceItem);
  const inferredSuggestions = allExtracted.filter(
    (item) => item.epistemicStatus === 'inferred'
  );

  const readiness = computeProjectReadiness(
    extraction,
    gapSummary,
    conflictSummary,
    scopeSummary,
    signOffRecord
  );

  const resolvedIds = signOffRecord?.resolvedClarificationIds ?? [];
  const clarificationQuestions = extractUnifiedClarificationQuestions(
    gapSummary,
    conflictSummary,
    scopeSummary,
    resolvedIds
  );

  return {
    reportMetadata: {
      reportId: `REPORT-${request.id}-${Date.now().toString(36).toUpperCase()}`,
      reportVersion: signOffRecord?.reportVersion ?? REPORT_VERSION,
      generatedAt: new Date().toISOString(),
      application: 'BriefReady (ClarityGuard 360)',
      disclaimer: REPORT_DISCLAIMER,
    },
    projectInfo: {
      requestId: request.id,
      projectName: request.projectName,
      clientName: request.clientName || 'Unspecified Client',
      createdAt: request.createdAt,
      originalRequest: request.originalRequest,
      additionalContext: request.additionalContext || undefined,
    },
    extractionSummary: {
      extractedAt: extraction.extractedAt,
      provider: extraction.provider,
      model: extraction.model,
      confirmedCount: confirmedRequirements.length,
      inferredCount: inferredSuggestions.length,
      confirmedRequirements,
      inferredSuggestions,
      sourceReferences: extraction.sourceReferences,
    },
    gapAnalysis: gapSummary,
    conflictAnalysis: conflictSummary,
    scopeAnalysis: scopeSummary,
    readiness,
    clarificationQuestions,
    signOffRecord: signOffRecord ?? null,
  };
}
