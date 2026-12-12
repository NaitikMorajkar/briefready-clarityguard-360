import { useState, useId } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  HelpCircle,
  Lock,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { ComprehensiveProjectReport, UnifiedClarificationItem } from '../types/report';
import type { ApprovalStatus, SignOffRecord } from '../types/signOff';

interface ClientReviewPanelProps {
  report: ComprehensiveProjectReport;
  onUpdateSignOff: (signOff: SignOffRecord) => void;
}

export function ClientReviewPanel({ report, onUpdateSignOff }: ClientReviewPanelProps) {
  const reviewerNameId = useId();
  const reviewerRoleId = useId();
  const commentsId = useId();
  const reportVersionId = useId();

  const [activeReviewSection, setActiveReviewSection] = useState<
    'all' | 'clarifications' | 'confirmed' | 'inferred' | 'exclusions' | 'conflicts'
  >('clarifications');

  const [status, setStatus] = useState<ApprovalStatus>(
    report.signOffRecord?.status ?? 'pending_review'
  );
  const [reviewerName, setReviewerName] = useState(
    report.signOffRecord?.reviewerName ?? ''
  );
  const [reviewerRole, setReviewerRole] = useState(
    report.signOffRecord?.reviewerRole ?? 'Client Project Lead'
  );
  const [comments, setComments] = useState(
    report.signOffRecord?.comments ?? ''
  );
  const [reportVersion, setReportVersion] = useState(
    report.signOffRecord?.reportVersion ?? 'v1.0.0'
  );

  const [resolvedIds, setResolvedIds] = useState<Set<string>>(
    new Set(report.signOffRecord?.resolvedClarificationIds ?? [])
  );

  const [validationError, setValidationError] = useState<string | null>(null);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState<string | null>(null);

  const toggleClarificationResolved = (id: string) => {
    setResolvedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      // Auto-save resolved IDs if sign-off record already exists or is being tracked
      if (report.signOffRecord) {
        const updated: SignOffRecord = {
          ...report.signOffRecord,
          resolvedClarificationIds: Array.from(next),
        };
        onUpdateSignOff(updated);
      }
      return next;
    });
  };

  const handleRecordSignOff = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const trimmedName = reviewerName.trim();
    if (status !== 'pending_review' && trimmedName.length === 0) {
      setValidationError('Reviewer name is required to record approval or requested changes.');
      return;
    }

    const signOffRecord: SignOffRecord = {
      id: report.signOffRecord?.id ?? `SIGNOFF-${Date.now().toString(36).toUpperCase()}`,
      requestId: report.projectInfo.requestId,
      projectName: report.projectInfo.projectName,
      clientName: report.projectInfo.clientName,
      status,
      reviewerName: trimmedName,
      reviewerRole: reviewerRole.trim(),
      approvalDate: new Date().toISOString(),
      comments: comments.trim(),
      reportVersion: reportVersion.trim() || 'v1.0.0',
      resolvedClarificationIds: Array.from(resolvedIds),
      reviewedRequirementIds: report.signOffRecord?.reviewedRequirementIds ?? [],
      acceptedScopeItemIds: report.signOffRecord?.acceptedScopeItemIds ?? [],
      rejectedScopeItemIds: report.signOffRecord?.rejectedScopeItemIds ?? [],
      signature: report.signOffRecord?.signature ?? trimmedName,
      disclaimer: report.reportMetadata.disclaimer,
    };

    onUpdateSignOff(signOffRecord);
    setSaveSuccessNotice(
      status === 'approved'
        ? 'Formal client approval recorded successfully.'
        : status === 'changes_requested'
          ? 'Changes requested recorded successfully.'
          : 'Review status recorded as Pending Review.'
    );

    setTimeout(() => {
      setSaveSuccessNotice(null);
    }, 4000);
  };

  const allClarifications = report.clarificationQuestions;
  const resolvedCount = allClarifications.filter((q) => resolvedIds.has(q.id)).length;
  const unresolvedCount = allClarifications.length - resolvedCount;

  return (
    <div className="space-y-6">
      {/* Review Header Card */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-teal-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-slate-50">
                Client Review & Sign-Off Workflow
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Review verified requirements, resolve clarification questions, and record explicit client approval for{' '}
              <span className="font-medium text-slate-200">{report.projectInfo.projectName}</span>.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wider ${
                report.signOffRecord?.status === 'approved'
                  ? 'border-teal-500/40 bg-teal-500/15 text-teal-200'
                  : report.signOffRecord?.status === 'changes_requested'
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                    : 'border-slate-700 bg-slate-800 text-slate-300'
              }`}
            >
              {report.signOffRecord?.status === 'approved' ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
                  <span>Approved</span>
                </>
              ) : report.signOffRecord?.status === 'changes_requested' ? (
                <>
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span>Changes Requested</span>
                </>
              ) : (
                <>
                  <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>Pending Review</span>
                </>
              )}
            </span>
          </div>
        </div>

        {/* Audit Status Counters */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-teal-500/30 bg-teal-950/20 p-3.5">
            <p className="text-xs font-medium text-teal-300">Confirmed Scope</p>
            <p className="mt-1 font-display text-2xl font-bold text-teal-200 tabular-nums">
              {report.readiness.confirmedRequirementsCount}
            </p>
            <p className="text-[11px] text-teal-400/80">Verbatim backed</p>
          </div>

          <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3.5">
            <p className="text-xs font-medium text-amber-300">Inferred Suggestions</p>
            <p className="mt-1 font-display text-2xl font-bold text-amber-200 tabular-nums">
              {report.readiness.inferredSuggestionsCount}
            </p>
            <p className="text-[11px] text-amber-400/80">Unconfirmed</p>
          </div>

          <div className="rounded-lg border border-red-500/30 bg-red-950/20 p-3.5">
            <p className="text-xs font-medium text-red-300">Critical / High Gaps</p>
            <p className="mt-1 font-display text-2xl font-bold text-red-200 tabular-nums">
              {report.readiness.criticalGapsCount + report.readiness.highGapsCount}
            </p>
            <p className="text-[11px] text-red-400/80">Unresolved</p>
          </div>

          <div className="rounded-lg border border-slate-700 bg-slate-900/60 p-3.5">
            <p className="text-xs font-medium text-slate-300">Clarifications Resolved</p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-100 tabular-nums">
              {resolvedCount}/{allClarifications.length}
            </p>
            <p className="text-[11px] text-slate-400">{unresolvedCount} remaining</p>
          </div>
        </div>
      </section>

      {/* Review Categories Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveReviewSection('clarifications')}
          className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
            activeReviewSection === 'clarifications'
              ? 'bg-teal-500 text-slate-950 font-semibold'
              : 'border border-slate-700 bg-[#0E1729] text-slate-300 hover:text-white'
          }`}
        >
          Clarifications ({unresolvedCount} open)
        </button>

        <button
          type="button"
          onClick={() => setActiveReviewSection('confirmed')}
          className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
            activeReviewSection === 'confirmed'
              ? 'bg-teal-500 text-slate-950 font-semibold'
              : 'border border-slate-700 bg-[#0E1729] text-slate-300 hover:text-white'
          }`}
        >
          Confirmed Scope ({report.readiness.confirmedRequirementsCount})
        </button>

        <button
          type="button"
          onClick={() => setActiveReviewSection('inferred')}
          className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
            activeReviewSection === 'inferred'
              ? 'bg-amber-400 text-slate-950 font-semibold'
              : 'border border-slate-700 bg-[#0E1729] text-slate-300 hover:text-white'
          }`}
        >
          Inferred Items ({report.readiness.inferredSuggestionsCount})
        </button>

        <button
          type="button"
          onClick={() => setActiveReviewSection('exclusions')}
          className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
            activeReviewSection === 'exclusions'
              ? 'bg-red-500 text-white font-semibold'
              : 'border border-slate-700 bg-[#0E1729] text-slate-300 hover:text-white'
          }`}
        >
          Exclusions ({report.scopeAnalysis.outOfScopeCount})
        </button>

        <button
          type="button"
          onClick={() => setActiveReviewSection('conflicts')}
          className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
            activeReviewSection === 'conflicts'
              ? 'bg-amber-400 text-slate-950 font-semibold'
              : 'border border-slate-700 bg-[#0E1729] text-slate-300 hover:text-white'
          }`}
        >
          Conflicts ({report.conflictAnalysis.totalConflicts})
        </button>
      </div>

      {/* Review Section Content */}
      {activeReviewSection === 'clarifications' && (
        <section aria-label="Clarifications section" className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Outstanding Clarification Questions
            </h3>
            <span className="text-xs text-slate-400">
              Click checkbox to mark questions answered by stakeholder
            </span>
          </div>

          {allClarifications.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#0E1729] p-6 text-center text-sm text-slate-400">
              No outstanding clarification questions identified.
            </div>
          ) : (
            <div className="space-y-2.5">
              {allClarifications.map((item) => {
                const isResolved = resolvedIds.has(item.id);

                return (
                  <div
                    key={item.id}
                    className={`flex items-start gap-3 rounded-lg border p-4 transition-colors ${
                      isResolved
                        ? 'border-teal-500/30 bg-teal-950/15 opacity-80'
                        : 'border-slate-800 bg-[#0E1729]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      id={`chk-${item.id}`}
                      checked={isResolved}
                      onChange={() => toggleClarificationResolved(item.id)}
                      className="mt-1 h-4 w-4 rounded border-slate-700 bg-slate-900 text-teal-500 focus:ring-teal-400 focus:ring-offset-slate-950"
                    />

                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-teal-400">
                          {item.id}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          {item.category}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span
                          className={`text-[11px] font-medium uppercase tracking-wider ${
                            item.severity === 'critical'
                              ? 'text-red-400'
                              : item.severity === 'high'
                                ? 'text-amber-400'
                                : 'text-teal-400'
                          }`}
                        >
                          {item.severity} severity
                        </span>

                        {isResolved && (
                          <span className="inline-flex items-center gap-1 rounded bg-teal-500/20 px-2 py-0.5 text-[10px] font-semibold text-teal-300">
                            <CheckCircle2 className="h-3 w-3" /> Resolved
                          </span>
                        )}
                      </div>

                      <p
                        className={`text-sm ${
                          isResolved ? 'line-through text-slate-400' : 'text-slate-200'
                        }`}
                      >
                        {item.question}
                      </p>

                      {item.notes && (
                        <p className="text-xs text-slate-400">
                          <span className="font-medium text-slate-300">Impact:</span> {item.notes}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeReviewSection === 'confirmed' && (
        <section aria-label="Confirmed scope section" className="space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Confirmed Deliverables & Explicit Commitments ({report.extractionSummary.confirmedCount})
          </h3>
          <div className="space-y-2.5">
            {report.extractionSummary.confirmedRequirements.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-teal-500/30 bg-teal-950/15 p-4 space-y-1.5"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-teal-400">{item.id}</span>
                  <span className="text-xs font-semibold uppercase tracking-wider text-teal-300">
                    {item.category.replace('_', ' ')}
                  </span>
                  <span className="rounded bg-teal-500/20 px-2 py-0.5 text-[10px] font-semibold text-teal-300">
                    Confirmed Evidence
                  </span>
                </div>
                <p className="text-sm text-slate-100">{item.description}</p>
                {item.sourceQuote && (
                  <blockquote className="text-xs text-slate-300 italic border-l-2 border-teal-500 pl-2">
                    &ldquo;{item.sourceQuote}&rdquo;
                  </blockquote>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {activeReviewSection === 'inferred' && (
        <section aria-label="Inferred suggestions section" className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-amber-200">
              Inferred Suggestions & Non-Confirmed Items ({report.extractionSummary.inferredCount})
            </h3>
            <span className="text-xs text-amber-400">
              Not confirmed by client quotations; requires client authorization
            </span>
          </div>
          <div className="space-y-2.5">
            {report.extractionSummary.inferredSuggestions.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-amber-500/30 bg-amber-950/15 p-4 space-y-1.5"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-amber-400">{item.id}</span>
                  <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                    {item.category.replace('_', ' ')}
                  </span>
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                    Inferred Suggestion
                  </span>
                </div>
                <p className="text-sm text-slate-200">{item.description}</p>
                <p className="text-xs text-amber-300/80">
                  Note: Do not commit to engineering backlog until client formally authorizes this item.
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeReviewSection === 'exclusions' && (
        <section aria-label="Scope exclusions section" className="space-y-3">
          <h3 className="font-display text-sm font-semibold text-red-200">
            Explicit Scope Exclusions ({report.scopeAnalysis.outOfScopeCount})
          </h3>
          <div className="space-y-2.5">
            {report.scopeAnalysis.items
              .filter((i) => i.classification === 'out_of_scope')
              .map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-red-500/30 bg-red-950/15 p-4 space-y-1.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-red-400">{item.id}</span>
                    <span className="text-xs font-semibold uppercase tracking-wider text-red-300">
                      Excluded from Release
                    </span>
                  </div>
                  <p className="text-sm text-slate-200">{item.description}</p>
                  <p className="text-xs text-red-300/80">{item.potentialImpact}</p>
                </div>
              ))}
          </div>
        </section>
      )}

      {activeReviewSection === 'conflicts' && (
        <section aria-label="Detected conflicts section" className="space-y-3">
          <h3 className="font-display text-sm font-semibold text-amber-200">
            Contradictory Requirements Detected ({report.conflictAnalysis.totalConflicts})
          </h3>
          <div className="space-y-2.5">
            {report.conflictAnalysis.conflicts.map((c) => (
              <div
                key={c.id}
                className="rounded-lg border border-red-500/30 bg-red-950/15 p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-red-400">{c.id}</span>
                  <span className="text-xs uppercase font-semibold text-red-300">
                    {c.category} conflict · {c.severity}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  <div className="bg-[#080E1A] p-2.5 rounded border border-slate-800">
                    <span className="text-slate-400 block mb-1">Statement A:</span>
                    <span className="text-slate-200">&ldquo;{c.firstStatement}&rdquo;</span>
                  </div>
                  <div className="bg-[#080E1A] p-2.5 rounded border border-slate-800">
                    <span className="text-slate-400 block mb-1">Statement B:</span>
                    <span className="text-slate-200">&ldquo;{c.secondStatement}&rdquo;</span>
                  </div>
                </div>
                <p className="text-xs text-slate-300">{c.explanation}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Formal Sign-Off Form */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6 space-y-5">
        <div className="border-b border-slate-800 pb-3">
          <h3 className="font-display text-base font-semibold text-slate-50 flex items-center gap-2">
            <Lock className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <span>Record Formal Stakeholder Sign-Off</span>
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Select an explicit approval state and record reviewer credentials. Approvals are never automatically granted.
          </p>
        </div>

        {validationError && (
          <div className="rounded-lg border border-red-500/40 bg-red-950/30 p-3.5 text-xs text-red-200 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {saveSuccessNotice && (
          <div className="rounded-lg border border-teal-500/40 bg-teal-950/30 p-3.5 text-xs text-teal-200 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0" />
            <span>{saveSuccessNotice}</span>
          </div>
        )}

        <form onSubmit={handleRecordSignOff} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Approval Status
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label
                className={`flex cursor-pointer items-center justify-between rounded-lg border p-3.5 transition-colors ${
                  status === 'approved'
                    ? 'border-teal-500 bg-teal-950/30 text-teal-200'
                    : 'border-slate-800 bg-[#080E1A] text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="approvalStatus"
                    value="approved"
                    checked={status === 'approved'}
                    onChange={() => setStatus('approved')}
                    className="text-teal-500 focus:ring-teal-400"
                  />
                  <span className="text-xs font-semibold">Approved</span>
                </div>
                <CheckCircle2 className="h-4 w-4 text-teal-400" />
              </label>

              <label
                className={`flex cursor-pointer items-center justify-between rounded-lg border p-3.5 transition-colors ${
                  status === 'changes_requested'
                    ? 'border-amber-500 bg-amber-950/30 text-amber-200'
                    : 'border-slate-800 bg-[#080E1A] text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="approvalStatus"
                    value="changes_requested"
                    checked={status === 'changes_requested'}
                    onChange={() => setStatus('changes_requested')}
                    className="text-amber-500 focus:ring-amber-400"
                  />
                  <span className="text-xs font-semibold">Changes Requested</span>
                </div>
                <AlertTriangle className="h-4 w-4 text-amber-400" />
              </label>

              <label
                className={`flex cursor-pointer items-center justify-between rounded-lg border p-3.5 transition-colors ${
                  status === 'pending_review'
                    ? 'border-slate-500 bg-slate-800/40 text-slate-200'
                    : 'border-slate-800 bg-[#080E1A] text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="approvalStatus"
                    value="pending_review"
                    checked={status === 'pending_review'}
                    onChange={() => setStatus('pending_review')}
                    className="text-slate-400 focus:ring-slate-400"
                  />
                  <span className="text-xs font-semibold">Pending Review</span>
                </div>
                <Clock className="h-4 w-4 text-slate-400" />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={reviewerNameId} className="block text-xs font-semibold text-slate-300 mb-1">
                Reviewer Full Name {status !== 'pending_review' && <span className="text-red-400">*</span>}
              </label>
              <input
                id={reviewerNameId}
                type="text"
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                placeholder="e.g. Alex Morgan, VP Engineering"
                className="w-full rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor={reviewerRoleId} className="block text-xs font-semibold text-slate-300 mb-1">
                Reviewer Role / Title
              </label>
              <input
                id={reviewerRoleId}
                type="text"
                value={reviewerRole}
                onChange={(e) => setReviewerRole(e.target.value)}
                placeholder="e.g. Client Lead, Product Owner"
                className="w-full rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor={commentsId} className="block text-xs font-semibold text-slate-300 mb-1">
                Optional Sign-Off Feedback / Conditions
              </label>
              <textarea
                id={commentsId}
                rows={2}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="e.g. Approved subject to SLA uptime confirmation in contract..."
                className="w-full rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor={reportVersionId} className="block text-xs font-semibold text-slate-300 mb-1">
                Report Version
              </label>
              <input
                id={reportVersionId}
                type="text"
                value={reportVersion}
                onChange={(e) => setReportVersion(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-xs text-slate-100 focus:border-teal-500 focus:outline-none font-mono"
              />
              <p className="mt-1 text-[11px] text-slate-500">Document revision indicator</p>
            </div>
          </div>

          {/* Legal Disclaimer Box */}
          <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3 text-[11px] text-slate-400 space-y-1">
            <p className="font-semibold text-slate-300 flex items-center gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
              <span>Application-Recorded Sign-Off Notice</span>
            </p>
            <p className="leading-relaxed">
              {report.reportMetadata.disclaimer}
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="submit"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-teal-500 px-5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-400 focus:ring-offset-2 focus:ring-offset-slate-950"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Record Sign-Off Decision</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
