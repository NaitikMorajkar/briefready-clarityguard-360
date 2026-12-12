import { useState, useId } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileSignature,
  Lock,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { ComprehensiveProjectReport } from '../types/report';
import type { ApprovalStatus, SignOffRecord } from '../types/signOff';
import { downloadSignOffPdf } from '../lib/exportEngine';

interface SignOffPanelProps {
  report: ComprehensiveProjectReport;
  onUpdateSignOff: (signOff: SignOffRecord) => void;
}

export function SignOffPanel({ report, onUpdateSignOff }: SignOffPanelProps) {
  const repNameId = useId();
  const signatureId = useId();
  const commentsId = useId();

  const [status, setStatus] = useState<ApprovalStatus>(
    report.signOffRecord?.status ?? 'pending_review'
  );
  const [reviewerName, setReviewerName] = useState(
    report.signOffRecord?.reviewerName ?? ''
  );
  const [signature, setSignature] = useState(
    report.signOffRecord?.signature ?? ''
  );
  const [comments, setComments] = useState(
    report.signOffRecord?.comments ?? ''
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const hasCriticalBlockers =
    report.readiness.criticalGapsCount > 0 ||
    report.readiness.unresolvedConflictsCount > 0;

  const canApprove = !hasCriticalBlockers;

  const handleSaveSignOff = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (status === 'approved' && !canApprove) {
      setErrorMsg(
        'Cannot approve while critical gaps or unresolved conflicts remain open.'
      );
      return;
    }

    if (status !== 'pending_review' && (!reviewerName.trim() || !signature.trim())) {
      setErrorMsg(
        'Client representative name and signature are required to record Approval or Rejection.'
      );
      return;
    }

    const record: SignOffRecord = {
      id:
        report.signOffRecord?.id ??
        `SIGNOFF-${Date.now().toString(36).toUpperCase()}`,
      requestId: report.projectInfo.requestId,
      projectName: report.projectInfo.projectName,
      clientName: report.projectInfo.clientName,
      status,
      reviewerName: reviewerName.trim(),
      reviewerRole: report.signOffRecord?.reviewerRole || 'Client Representative',
      signature: signature.trim(),
      approvalDate: new Date().toISOString(),
      comments: comments.trim(),
      reportVersion: report.signOffRecord?.reportVersion || 'v1.0.0',
      resolvedClarificationIds: report.signOffRecord?.resolvedClarificationIds ?? [],
      reviewedRequirementIds: report.signOffRecord?.reviewedRequirementIds ?? [],
      acceptedScopeItemIds: report.signOffRecord?.acceptedScopeItemIds ?? [],
      rejectedScopeItemIds: report.signOffRecord?.rejectedScopeItemIds ?? [],
      disclaimer: report.reportMetadata.disclaimer,
    };

    onUpdateSignOff(record);
    setNoticeMsg(
      status === 'approved'
        ? 'Sign-off document marked as Approved.'
        : status === 'rejected'
          ? 'Sign-off document marked as Rejected.'
          : 'Sign-off document saved as Pending Approval.'
    );
    setTimeout(() => setNoticeMsg(null), 4000);
  };

  const handleDownloadSignOffPdf = () => {
    const ok = downloadSignOffPdf(report);
    if (ok) {
      setNoticeMsg('Client Sign-Off PDF downloaded successfully.');
      setTimeout(() => setNoticeMsg(null), 4000);
    }
  };

  const deliverables = report.extractionSummary.confirmedRequirements.filter(
    (item) => item.category === 'deliverable'
  );
  const constraints = report.extractionSummary.confirmedRequirements.filter(
    (item) => item.category === 'constraint'
  );

  return (
    <div className="space-y-6">
      {noticeMsg && (
        <div
          role="status"
          className="rounded-lg border border-teal-500/40 bg-teal-950/30 p-3.5 text-xs text-teal-200 flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* Document Header */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6 space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FileSignature className="h-5 w-5 text-teal-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-slate-50">
                Formal Client Sign-Off Document
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Official scope baseline for{' '}
              <span className="font-medium text-slate-200">
                {report.projectInfo.projectName}
              </span>{' '}
              ({report.projectInfo.clientName || 'Client'}).
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wider ${
                report.signOffRecord?.status === 'approved'
                  ? 'border-teal-500/40 bg-teal-500/15 text-teal-200'
                  : report.signOffRecord?.status === 'rejected'
                    ? 'border-red-500/40 bg-red-500/15 text-red-200'
                    : 'border-amber-500/40 bg-amber-500/15 text-amber-200'
              }`}
            >
              {report.signOffRecord?.status === 'approved' ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-400" />
                  <span>Approved</span>
                </>
              ) : report.signOffRecord?.status === 'rejected' ? (
                <>
                  <XCircle className="h-3.5 w-3.5 text-red-400" />
                  <span>Rejected</span>
                </>
              ) : (
                <>
                  <Clock className="h-3.5 w-3.5 text-amber-400" />
                  <span>Pending Approval</span>
                </>
              )}
            </span>

            <button
              type="button"
              onClick={handleDownloadSignOffPdf}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-teal-400 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Download Sign-Off PDF
            </button>
          </div>
        </div>

        {/* Outstanding Risks Banner */}
        {hasCriticalBlockers && (
          <div className="rounded-lg border border-red-500/40 bg-red-950/20 p-4 text-xs text-red-200 flex items-start gap-3">
            <ShieldAlert className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-red-100">
                Mandatory Approval Gate: Critical Risks Outstanding
              </p>
              <p className="mt-1 text-red-200/80">
                {report.readiness.criticalGapsCount} critical gap(s) and{' '}
                {report.readiness.unresolvedConflictsCount} unresolved conflict(s)
                remain. Approval is locked until these are resolved.
              </p>
            </div>
          </div>
        )}

        {/* Scope Baseline Grid */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-slate-800 bg-[#0A111E] p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-teal-400">
              Confirmed Requirements ({report.extractionSummary.confirmedCount})
            </h3>
            <ul className="mt-2.5 space-y-1.5 text-xs text-slate-300">
              {report.extractionSummary.confirmedRequirements.slice(0, 6).map((req) => (
                <li key={req.id} className="flex items-start gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-teal-400 shrink-0 mt-0.5" />
                  <span>{req.description}</span>
                </li>
              ))}
              {report.extractionSummary.confirmedCount === 0 && (
                <li className="text-slate-500 italic">No confirmed requirements.</li>
              )}
            </ul>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0A111E] p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Approved Deliverables ({deliverables.length}) & Constraints ({constraints.length})
            </h3>
            <ul className="mt-2.5 space-y-1.5 text-xs text-slate-300">
              {deliverables.slice(0, 4).map((d) => (
                <li key={d.id}>• Deliverable: {d.description}</li>
              ))}
              {constraints.slice(0, 3).map((c) => (
                <li key={c.id} className="text-slate-400">
                  • Constraint (Budget/Timeline): {c.description}
                </li>
              ))}
              {deliverables.length === 0 && constraints.length === 0 && (
                <li className="text-slate-500 italic">
                  No explicit deliverables or budget/timeline constraints recorded.
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Scope Change Policy */}
        <div className="rounded-lg border border-slate-800 bg-[#0A111E] p-4 text-xs text-slate-300">
          <p className="font-semibold text-slate-100">Scope Change Policy</p>
          <p className="mt-1 text-slate-400">
            Any additions, modifications, or inferred suggestions not explicitly confirmed
            above require a formal Change Request with updated timeline and budget impact
            assessment prior to implementation.
          </p>
        </div>

        {/* Sign-Off Form */}
        <form onSubmit={handleSaveSignOff} className="space-y-4 border-t border-slate-800 pt-5">
          {errorMsg && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor={repNameId} className="block text-xs font-medium text-slate-300">
                Client Representative Name
              </label>
              <input
                id={repNameId}
                type="text"
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                placeholder="e.g., Jane Doe"
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0A111E] px-3 py-2 text-xs text-slate-100 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor={signatureId} className="block text-xs font-medium text-slate-300">
                Electronic Signature
              </label>
              <input
                id={signatureId}
                type="text"
                value={signature}
                onChange={(e) => setSignature(e.target.value)}
                placeholder="Type full name to sign"
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0A111E] px-3 py-2 text-xs italic text-slate-100 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-300">
                Approval Decision
              </span>
              <div className="mt-1.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => setStatus('pending_review')}
                  className={`flex-1 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                    status === 'pending_review'
                      ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                      : 'border-slate-700 bg-[#0A111E] text-slate-400'
                  }`}
                >
                  Pending
                </button>
                <button
                  type="button"
                  disabled={!canApprove}
                  onClick={() => setStatus('approved')}
                  className={`flex-1 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                    !canApprove
                      ? 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-600'
                      : status === 'approved'
                        ? 'border-teal-500 bg-teal-500/20 text-teal-200'
                        : 'border-slate-700 bg-[#0A111E] text-slate-400'
                  }`}
                >
                  {!canApprove && <Lock className="inline h-3 w-3 mr-1" />}
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('rejected')}
                  className={`flex-1 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                    status === 'rejected'
                      ? 'border-red-500 bg-red-500/20 text-red-200'
                      : 'border-slate-700 bg-[#0A111E] text-slate-400'
                  }`}
                >
                  Reject
                </button>
              </div>
            </div>
          </div>

          <div>
            <label htmlFor={commentsId} className="block text-xs font-medium text-slate-300">
              Sign-Off Notes / Conditions
            </label>
            <textarea
              id={commentsId}
              rows={2}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder="Optional sign-off remarks or conditions..."
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0A111E] px-3 py-2 text-xs text-slate-100 focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-teal-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-teal-400 transition-colors"
            >
              Record Sign-Off Decision
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
