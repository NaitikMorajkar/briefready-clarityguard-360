import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  Copy,
  HelpCircle,
  Sparkles,
  X,
} from 'lucide-react';
import type { ClarificationAnswer } from '../types/clarification';
import type {
  ClarificationQuestion,
  ClarificationPriority,
  ClarificationWorkspaceState,
} from '../types/clarification';
import {
  classifyQuestionPriority,
  computeClarificationSummary,
  createClarificationWorkspaceState,
  generateContextualQuestions,
  recordClarificationAnswer,
  resetDuplicateRegistry,
  toggleClarificationResolved,
} from '../lib/clarificationWorkspace';
import type { ConflictDetectorSummary } from '../types/conflictDetector';
import type { DetectedGap } from '../types/gapRadar';
import type { ScopeGuardSummary } from '../types/scopeGuard';

const PRIORITY_ORDER: ClarificationPriority[] = [
  'critical',
  'important',
  'optional',
];

const PRIORITY_LABELS: Record<ClarificationPriority, string> = {
  critical: 'Critical',
  important: 'Important',
  optional: 'Optional',
};

const PRIORITY_COLORS: Record<ClarificationPriority, string> = {
  critical: 'border-red-500/40 bg-red-500/15 text-red-200',
  important: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
  optional: 'border-teal-500/40 bg-teal-500/15 text-teal-200',
};

interface ClarificationWorkspacePanelProps {
  gapSummary: { gaps: DetectedGap[] };
  conflictSummary: ConflictDetectorSummary;
  scopeSummary: ScopeGuardSummary;
  resolvedClarificationIds?: string[];
  onAnswersChange?: (answers: Record<string, ClarificationAnswer>) => void;
  onResolvedChange?: (resolvedIds: string[]) => void;
}

export function ClarificationWorkspacePanel({
  gapSummary,
  conflictSummary,
  scopeSummary,
  resolvedClarificationIds = [],
  onAnswersChange,
  onResolvedChange,
}: ClarificationWorkspacePanelProps) {
  // Generate questions once; reset registry to avoid cross-test leakage
  resetDuplicateRegistry();
  const generatedQuestions = useMemo(
    () =>
      generateContextualQuestions(
        gapSummary,
        conflictSummary,
        scopeSummary,
        resolvedClarificationIds
      ),
    [gapSummary, conflictSummary, scopeSummary, resolvedClarificationIds.join(',')]
  );

  const [state, setState] = useState<ClarificationWorkspaceState>(() =>
    createClarificationWorkspaceState(generatedQuestions)
  );

  // Re-sync state when external resolved IDs change (e.g., from sign-off record)
  const summary = useMemo(() => computeClarificationSummary(state), [state]);

  const handleCopyQuestion = (questionText: string) => {
    navigator.clipboard.writeText(questionText).catch(() => {
      // Clipboard API may not be available in all environments; silent fallback
    });
  };

  const handleAnswerChange = (
    questionId: string,
    answer: string,
    resolved: boolean
  ) => {
    const next = recordClarificationAnswer(state, questionId, answer, resolved);
    setState(next);
    onAnswersChange?.(next.answers);
    onResolvedChange?.(Array.from(next.resolvedIds));
  };

  const handleToggleResolved = (questionId: string) => {
    const next = toggleClarificationResolved(state, questionId);
    setState(next);
    onAnswersChange?.(next.answers);
    onResolvedChange?.(Array.from(next.resolvedIds));
  };

  const getQuestionsByPriority = (priority: ClarificationPriority) =>
    state.questions.filter((q) => q.priority === priority);

  const formatPriorityLabel = (priority: ClarificationPriority) =>
    PRIORITY_LABELS[priority];

  const formatSeverityLabel = (severity: string) =>
    severity.charAt(0).toUpperCase() + severity.slice(1);

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-teal-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-slate-50">
                Client Clarification Workspace
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Contextual questions generated from detected gaps, conflicts, and scope items.{' '}
              <span className="font-medium text-slate-200">{summary.total}</span>{' '}
              questions identified.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-xs font-medium text-slate-300">
              <span className="font-mono font-bold text-teal-300 tabular-nums">
                {summary.resolved}
              </span>{' '}
              {summary.resolved === 1 ? 'Resolved' : 'Resolved'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-xs font-medium text-slate-300">
              <span className="font-mono font-bold text-amber-300 tabular-nums">
                {summary.unresolved}
              </span>{' '}
              {summary.unresolved === 1 ? 'Open' : 'Open'}
            </span>
          </div>
        </div>
      </section>

      {/* Priority Groups */}
      {PRIORITY_ORDER.map(
        (priority) => {
          const priorityQuestions = getQuestionsByPriority(priority);
          if (priorityQuestions.length === 0) {
            return null;
          }

          return (
            <section
              key={priority}
              className="rounded-xl border border-slate-800 bg-[#0E1729] p-6"
            >
              <div className="flex items-center gap-2 border-b border-slate-800 pb-3 mb-4">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${PRIORITY_COLORS[priority]}`}
                >
                  {formatPriorityLabel(priority)}
                </span>
                <p className="text-xs text-slate-400">
                  {priorityQuestions.length} question{
                    priorityQuestions.length === 1 ? '' : 's'
                  }
                </p>
              </div>

              <div className="space-y-3">
                {priorityQuestions.map((question) => {
                  const isResolved = state.resolvedIds.has(question.id);
                  const existingAnswer = state.answers[question.id];

                  return (
                    <article
                      key={question.id}
                      className={`rounded-lg border p-4 space-y-3 transition-colors ${
                        isResolved
                          ? 'border-teal-500/30 bg-teal-950/15 opacity-90'
                          : 'border-slate-800 bg-[#0E1729]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-teal-400 tabular-nums">
                            {question.id}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${PRIORITY_COLORS[question.priority]}`}
                          >
                            {formatPriorityLabel(question.priority)}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                            {question.category}
                          </span>
                        </div>

                        {isResolved && (
                          <span className="inline-flex items-center gap-1 rounded bg-teal-500/20 px-2 py-0.5 text-[10px] font-semibold text-teal-300">
                            <CheckCircle2 className="h-3 w-3" /> Resolved
                          </span>
                        )}
                      </div>

                      <div className="space-y-2">
                        <p className="text-sm font-semibold text-slate-100 leading-relaxed">
                          {question.question}
                        </p>

                        <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3 space-y-1">
                          <p className="text-xs font-semibold text-amber-300 flex items-center gap-1">
                            <HelpCircle className="h-3 w-3" aria-hidden="true" />
                            <span>Why this matters</span>
                          </p>
                          <p className="text-xs leading-relaxed text-slate-200">
                            {question.whyItMatters}
                          </p>
                        </div>
                      </div>

                      {/* Answer Input */}
                      <div className="space-y-2">
                        <label className="text-xs font-medium text-slate-300">
                          Client Answer
                        </label>
                        <div className="flex items-end gap-2">
                          <textarea
                            value={existingAnswer?.answer ?? ''}
                            onChange={(e) =>
                              handleAnswerChange(
                                question.id,
                                e.target.value,
                                isResolved
                              )
                            }
                            rows={2}
                            placeholder="Record the client's response here..."
                            className="w-full rounded-lg border border-slate-700 bg-[#080E1A] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-teal-500 focus:outline-none resize-y"
                          />
                          <button
                            type="button"
                            title="Copy question"
                            onClick={() => handleCopyQuestion(question.question)}
                            className="min-h-[10px] rounded-lg border border-slate-700 bg-[#080E1A] px-2.5 py-1.5 text-xs text-slate-400 hover:text-white transition-colors"
                            aria-label={`Copy question: ${question.question}`}
                          >
                            <Copy className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                        {existingAnswer?.answer && (
                          <p className="text-xs text-teal-300/80 italic">
                            Answered at {new Date(
                              existingAnswer.answeredAt
                            ).toLocaleString()}
                          </p>
                        )}
                      </div>

                      {/* Resolve Toggle */}
                      <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                        <input
                          type="checkbox"
                          id={`resolve-${question.id}`}
                          checked={isResolved}
                          onChange={() => handleToggleResolved(question.id)}
                          className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-teal-500 focus:ring-teal-400 focus:ring-offset-slate-950"
                        />
                        <label
                          htmlFor={`resolve-${question.id}`}
                          className={`text-xs font-medium ${
                            isResolved
                              ? 'text-teal-400'
                              : 'text-slate-300'
                          }`}
                        >
                          Mark as {isResolved ? 'unresolved' : 'resolved'}
                        </label>
                        <button
                          type="button"
                          onClick={() => handleCopyQuestion(question.question)}
                          className="ml-auto text-[10px] font-medium text-slate-500 hover:text-white transition-colors"
                        >
                          <ClipboardCopy className="h-3 w-3 mr-1" aria-hidden="true" />
                          Copy question
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        }
      )}

      {/* Clarification Summary */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3 mb-4">
          <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h3 className="font-display text-base font-semibold text-slate-50">
            Clarification Summary
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 mb-4">
          <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-4">
            <p className="text-xs font-medium text-slate-400">Total Questions</p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-100 tabular-nums">
              {summary.total}
            </p>
          </div>
          <div className="rounded-lg border border-teal-500/30 bg-teal-950/20 p-4">
            <p className="text-xs font-medium text-teal-300">Resolved</p>
            <p className="mt-1 font-display text-2xl font-bold text-teal-200 tabular-nums">
              {summary.resolved}
            </p>
          </div>
          <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-4">
            <p className="text-xs font-medium text-amber-300">Unresolved</p>
            <p className="mt-1 font-display text-2xl font-bold text-amber-200 tabular-nums">
              {summary.unresolved}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-4">
            <p className="text-xs font-medium text-slate-400 mb-2">
              By Priority
            </p>
            {PRIORITY_ORDER.map(
              (priority) => {
                const bucket = summary.byPriority[priority];
                const pct =
                  bucket.total > 0
                    ? Math.round((bucket.resolved / bucket.total) * 100)
                    : 0;
                return (
                  <div
                    key={priority}
                    className="flex items-center justify-between py-1.5 border-b border-slate-900/50 last:border-0"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${PRIORITY_COLORS[priority]}`}
                      >
                        {formatPriorityLabel(priority)}
                      </span>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-medium text-slate-200 tabular-nums">
                        {bucket.resolved} / {bucket.total}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {pct}% resolved
                      </p>
                    </div>
                  </div>
                );
              }
            )}
          </div>

          {summary.unresolvedCritical.length > 0 && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/30 p-4">
              <p className="text-xs font-medium text-red-300 mb-2">
                Unresolved Critical Questions
              </p>
              <ul className="space-y-1 text-xs text-slate-200 list-disc list-inside">
                {summary.unresolvedCritical.map((q) => (
                  <li key={q.id}>{q.question}</li>
                ))}
              </ul>
            </div>
          )}

          {summary.remainingGaps.length > 0 && summary.unresolvedCritical.length === 0 && (
            <div className="rounded-lg border border-teal-500/30 bg-teal-950/20 p-4">
              <p className="text-xs font-medium text-teal-300 mb-2">
                Remaining Open Questions
              </p>
              <ul className="space-y-1 text-xs text-slate-200 list-disc list-inside">
                {summary.remainingGaps.map((q) => (
                  <li key={q.id}>{q.question}</li>
                ))}
              </ul>
            </div>
          )}

          {summary.total === 0 && (
            <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-6 text-center text-sm text-slate-400">
              No clarification questions identified. All gaps, conflicts, and scope items are resolved.
            </div>
          )}
        </div>

        <p className="mt-3 text-[10px] text-slate-500">
          Answers are recorded for the active session only and are never automatically treated as verified requirements. Client review is required before any answer updates confirmed scope.
        </p>
      </section>
    </div>
  );
}
