import type { DetectedGap } from '../types/gapRadar';
import type { DetectedConflict } from '../types/conflictDetector';
import type { ScopeItem } from '../types/scopeGuard';
import type {
  ClarificationAnswer,
  ClarificationPriority,
  ClarificationQuestion,
  ClarificationWorkspaceState,
  ClarificationSummary,
} from '../types/clarification';

const SEEN_QUESTION_TEXTS = new Set<string>();

/**
 * Normalizes a question text for duplicate detection.
 * Lowercases, collapses whitespace, removes trailing punctuation.
 */
function normalizeQuestionText(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/, '')
    .trim();
}

/**
 * Resets the duplicate-detection registry. Used in tests to ensure isolation.
 */
export function resetDuplicateRegistry(): void {
  SEEN_QUESTION_TEXTS.clear();
}

/**
 * Classifies a clarification question priority based on deterministic rules:
 * - Critical: gap.severity === 'critical' or conflict.severity === 'critical'
 *               (materially affects deadlines, budget, scope, or deliverables)
 * - Important: gap.severity === 'high' or conflict.severity === 'high'
 * - Optional: everything else
 *
 * Never invents values; uses only the provided severity.
 */
export function classifyQuestionPriority(
  severity: 'critical' | 'high' | 'medium' | 'low'
): ClarificationPriority {
  if (severity === 'critical') {
    return 'critical';
  }
  if (severity === 'high') {
    return 'important';
  }
  return 'optional';
}

/**
 * Checks whether a question text is a near-duplicate of one already seen.
 * Uses simple normalized text comparison to avoid generic/duplicate questions.
 */
function isDuplicateQuestion(questionText: string): boolean {
  const normalized = normalizeQuestionText(questionText);
  if (SEEN_QUESTION_TEXTS.has(normalized)) {
    return true;
  }
  SEEN_QUESTION_TEXTS.add(normalized);
  return false;
}

/**
 * Generates contextual clarification questions from detected gaps, conflicts,
 * and scope items. Each question is tied to a specific source item with
 * a "why it matters" explanation. Duplicate question texts are suppressed.
 *
 * Never invents answers or modifies confirmed requirements.
 */
export function generateContextualQuestions(
  gapSummary: { gaps: DetectedGap[] },
  conflictSummary: { conflicts: DetectedConflict[] },
  scopeSummary: { items: ScopeItem[] },
  resolvedClarificationIds: string[] = []
): ClarificationQuestion[] {
  const questions: ClarificationQuestion[] = [];
  const resolvedSet = new Set(resolvedClarificationIds);

  // 1. Generate from Gap Radar
  for (const gap of gapSummary.gaps ?? []) {
    const primaryQuestion =
      gap.clarificationQuestions?.[0] || `What is the ${gap.category.replace(/_/g, ' ')} for this project?`;

    if (isDuplicateQuestion(primaryQuestion)) {
      continue;
    }

    questions.push({
      id: gap.id,
      sourceEngine: 'gap_radar',
      category: `${gap.category.toUpperCase()} GAP`,
      question: primaryQuestion,
      whyItMatters: gap.impactRationale,
      severity: gap.severity,
      priority: classifyQuestionPriority(gap.severity),
      resolved: resolvedSet.has(gap.id),
    });

    // Additional clarification questions from the same gap (skip duplicates)
    for (const additional of gap.clarificationQuestions.slice(1)) {
      if (isDuplicateQuestion(additional)) {
        continue;
      }
      questions.push({
        id: `${gap.id}-${questions.length}`,
        sourceEngine: 'gap_radar',
        category: `${gap.category.toUpperCase()} GAP`,
        question: additional,
        whyItMatters: gap.impactRationale,
        severity: gap.severity,
        priority: classifyQuestionPriority(gap.severity),
        resolved: resolvedSet.has(gap.id),
      });
    }
  }

  // 2. Generate from Conflict Detector
  for (const conflict of conflictSummary.conflicts ?? []) {
    if (isDuplicateQuestion(conflict.clarificationQuestion)) {
      continue;
    }

    questions.push({
      id: conflict.id,
      sourceEngine: 'conflict_detector',
      category: `${conflict.category.toUpperCase()} CONFLICT`,
      question: conflict.clarificationQuestion,
      whyItMatters: conflict.explanation,
      severity: conflict.severity,
      priority: classifyQuestionPriority(conflict.severity),
      resolved: resolvedSet.has(conflict.id),
    });
  }

  // 3. Generate from Scope Guard (needs_clarification and scope_creep_risk items)
  for (const scopeItem of scopeSummary.items ?? []) {
    if (
      scopeItem.classification !== 'needs_clarification' &&
      scopeItem.classification !== 'scope_creep_risk'
    ) {
      continue;
    }

    const questionText = scopeItem.recommendedAction || `Clarify scope for: ${scopeItem.title}`;
    if (isDuplicateQuestion(questionText)) {
      continue;
    }

    questions.push({
      id: scopeItem.id,
      sourceEngine: 'scope_guard',
      category:
        scopeItem.classification === 'scope_creep_risk'
          ? 'SCOPE CREEP RISK'
          : 'AMBIGUOUS SCOPE',
      question: questionText,
      whyItMatters: scopeItem.explanation,
      severity: scopeItem.severity,
      priority: classifyQuestionPriority(scopeItem.severity),
      resolved: resolvedSet.has(scopeItem.id),
    });
  }

  // Sort by priority (critical first), then by severity
  const priorityOrder: Record<ClarificationPriority, number> = {
    critical: 0,
    important: 1,
    optional: 2,
  };

  return questions.sort((a, b) => {
    const pa = priorityOrder[a.priority];
    const pb = priorityOrder[b.priority];
    if (pa !== pb) {
      return pa - pb;
    }
    const severityOrder: Record<'critical' | 'high' | 'medium' | 'low', number> = {
      critical: 0,
      high: 1,
      medium: 2,
      low: 3,
    };
    return severityOrder[a.severity] - severityOrder[b.severity];
  });
}

/**
 * Records a client answer for a clarification question.
 * Never auto-verifies the answer as a confirmed requirement.
 */
export function recordClarificationAnswer(
  state: ClarificationWorkspaceState,
  questionId: string,
  answer: string,
  resolved: boolean
): ClarificationWorkspaceState {
  const trimmedAnswer = answer.trim();
  const nextAnswers: Record<string, ClarificationAnswer> = { ...state.answers };
  const nextResolved = new Set(state.resolvedIds);

  if (trimmedAnswer.length > 0) {
    nextAnswers[questionId] = {
      questionId,
      answer: trimmedAnswer,
      answeredAt: new Date().toISOString(),
      resolved,
    };
  }

  if (resolved) {
    nextResolved.add(questionId);
  } else {
    nextResolved.delete(questionId);
  }

  return {
    questions: state.questions.map((q) =>
      q.id === questionId ? { ...q, resolved, answer: trimmedAnswer || q.answer } : q
    ),
    answers: nextAnswers,
    resolvedIds: nextResolved,
  };
}

/**
 * Toggles the resolved status of a clarification question without recording an answer.
 */
export function toggleClarificationResolved(
  state: ClarificationWorkspaceState,
  questionId: string
): ClarificationWorkspaceState {
  const nextResolved = new Set(state.resolvedIds);
  if (nextResolved.has(questionId)) {
    nextResolved.delete(questionId);
  } else {
    nextResolved.add(questionId);
  }

  return {
    questions: state.questions.map((q) =>
      q.id === questionId ? { ...q, resolved: nextResolved.has(questionId) } : q
    ),
    answers: state.answers,
    resolvedIds: nextResolved,
  };
}

/**
 * Creates an initial workspace state from generation results.
 */
export function createClarificationWorkspaceState(
  questions: ClarificationQuestion[]
): ClarificationWorkspaceState {
  return {
    questions,
    answers: {},
    resolvedIds: new Set(questions.filter((q) => q.resolved).map((q) => q.id)),
  };
}

/**
 * Computes a clarification summary from the current workspace state.
 */
export function computeClarificationSummary(
  state: ClarificationWorkspaceState
): ClarificationSummary {
  const { questions, resolvedIds } = state;
  const total = questions.length;
  const resolved = questions.filter((q) => resolvedIds.has(q.id)).length;
  const unresolved = total - resolved;

  const byPriority: Record<ClarificationPriority, { total: number; resolved: number }> = {
    critical: { total: 0, resolved: 0 },
    important: { total: 0, resolved: 0 },
    optional: { total: 0, resolved: 0 },
  };

  for (const q of questions) {
    const bucket = byPriority[q.priority];
    bucket.total += 1;
    if (resolvedIds.has(q.id)) {
      bucket.resolved += 1;
    }
  }

  const unresolvedCritical = questions.filter(
    (q) => q.priority === 'critical' && !resolvedIds.has(q.id)
  );

  const remainingGaps = questions.filter((q) => !resolvedIds.has(q.id));

  return {
    total,
    resolved,
    unresolved,
    byPriority,
    unresolvedCritical,
    remainingGaps,
  };
}
