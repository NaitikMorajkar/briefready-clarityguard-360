import { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  FileText,
  HelpCircle,
  Loader2,
  RotateCw,
  Save,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  ScopeDriftChange,
  ScopeDriftChangeType,
  ScopeDriftResult,
  ScopeDriftStatus,
} from '../../types/scopeDrift';
import type { WorkspaceView } from '../../types/request';
import {
  detectScopeDrift,
  applyScopeDriftDecision,
  formatChangeTypeLabel,
  formatStatusLabel,
  formatStatusColor,
  formatEvidenceColor,
  isValidChangeType,
} from '../../lib/scopeDriftEngine';
import type {
  ExtractedItem,
  ProjectRequest,
  StructuredExtractionResult,
} from '../../types/request';
import {
  isConfirmedEvidenceItem,
  getAllExtractedItems,
} from '../../lib/extractionWorkflow';

interface ScopeDriftDetectorProps {
  requests: ProjectRequest[];
  selectedRequestId: string | null;
  onSelectRequestId: (requestId: string) => void;
  onSendToImpactSimulator: (
    requestId: string,
    change: ScopeDriftChange
  ) => void;
  onRequestClarification: (
    requestId: string,
    change: ScopeDriftChange,
    question: string
  ) => void;
  onNavigate: (view: WorkspaceView) => void;
}

interface BaselineSectionProps {
  request: ProjectRequest | null;
}

function BaselineSection({ request }: BaselineSectionProps) {
  const extraction = request?.extraction ?? null;
  const allItems = extraction ? getAllExtractedItems(extraction) : [];

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
      <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-4 mb-5">
        <div>
          <h3 className="font-medium text-slate-100">Original Approved Baseline</h3>
          <p className="mt-0.5 text-[10px] text-slate-500">
            Preserved from the extracted client brief — read-only reference.
          </p>
        </div>
        <span
          className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider border-slate-700 bg-transparent text-slate-400"
        >
          Baseline
        </span>
      </div>

      {!request ? (
        <p className="text-xs text-slate-400 italic text-center py-8">
          No project request selected. Choose a request from the workspace to
          establish the baseline.
        </p>
      ) : !extraction ? (
        <p className="text-xs text-slate-400 italic text-center py-8">
          This project has not been extracted yet. Run requirements extraction
          first to establish a baseline.
        </p>
      ) : (
        <div className="space-y-3">
          {allItems.map((item: ExtractedItem) => (
            <div
              key={item.id}
              className="rounded-lg border border-slate-800 bg-[#080E1A] p-3"
            >
              <div className="flex items-start justify-between gap-2 mb-1">
                <span className="font-mono text-xs font-bold text-slate-200 tabular-nums">
                  {item.id}
                </span>
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                    item.category === 'functional_requirement'
                      ? 'border-teal-500/30 bg-teal-500/15 text-teal-200'
                      : item.category === 'non_functional_requirement'
                        ? 'border-amber-500/30 bg-amber-500/15 text-amber-200'
                        : item.category === 'deliverable'
                          ? 'border-blue-500/30 bg-blue-500/15 text-blue-200'
                          : item.category === 'constraint'
                            ? 'border-red-500/30 bg-red-500/15 text-red-200'
                            : 'border-slate-700 bg-slate-800 text-slate-300'
                  }`}
                >
                  {item.category.replace(/_/g, ' ')}
                </span>
              </div>
              <p className="text-sm text-slate-100 leading-relaxed">
                {item.description}
              </p>
              {item.sourceQuote && (
                <blockquote className="mt-1.5 text-[10px] leading-relaxed text-slate-500 border-l-2 border-teal-500/40 pl-3 italic">
                  &ldquo;{item.sourceQuote}&rdquo;
                </blockquote>
              )}
              <p className="mt-1.5 text-[10px] text-slate-500">
                {isConfirmedEvidenceItem(item)
                  ? 'Confirmed evidence'
                  : 'Inferred — no direct quotation'}
              </p>
            </div>
          ))}
          {allItems.length === 0 && (
            <p className="text-xs text-slate-400 italic text-center py-4">
              No requirements in baseline.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

interface NewRequestSectionProps {
  newRequest: string;
  onNewRequestChange: (value: string) => void;
  onDetect: () => void;
  isDetecting: boolean;
}

function NewRequestSection({
  newRequest,
  onNewRequestChange,
  onDetect,
  isDetecting,
}: NewRequestSectionProps) {
  return (
    <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
      <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-4 mb-4">
        <div>
          <h3 className="font-medium text-slate-100">New Client Request</h3>
          <p className="mt-0.5 text-[10px] text-slate-500">
            Paste the client&rsquo;s new message to compare against the baseline.
          </p>
        </div>
      </div>

      <textarea
        value={newRequest}
        onChange={(e) => onNewRequestChange(e.target.value)}
        rows={6}
        placeholder="Paste the new client request here&hellip;"
        className="w-full rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none resize-y"
      />

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={onDetect}
          disabled={isDetecting || !newRequest.trim()}
          className="flex-1 min-h-[44px] rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
        >
          {isDetecting ? (
            <span className="flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Detecting drift&hellip;</span>
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              <Zap className="h-4 w-4" aria-hidden="true" />
              <span>Detect Scope Drift</span>
            </span>
          )}
        </button>
      </div>
    </section>
  );
}

interface DriftResultCardProps {
  result: ScopeDriftResult;
  requestId: string | null;
  onDecision: (changeId: string, status: ScopeDriftStatus) => void;
  onSendToImpactSimulator: (
    requestId: string,
    change: ScopeDriftChange
  ) => void;
  onRequestClarification: (
    requestId: string,
    change: ScopeDriftChange,
    question: string
  ) => void;
}

function DriftResultCard({
  result,
  requestId,
  onDecision,
  onSendToImpactSimulator,
  onRequestClarification,
}: DriftResultCardProps) {
  const { summary, changes } = result;

  const reviewChanges = changes.filter((c: ScopeDriftChange) => c.status === 'review');
  const acceptedChanges = changes.filter((c: ScopeDriftChange) => c.status === 'accepted');
  const rejectedChanges = changes.filter((c: ScopeDriftChange) => c.status === 'rejected');
  const clarificationChanges = changes.filter((c: ScopeDriftChange) => c.status === 'clarification');

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
      <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-4 mb-5">
        <div>
          <h3 className="font-medium text-slate-100">Detected Changes</h3>
          <p className="mt-0.5 text-[10px] text-slate-500">
            Every change is backed by verifiable evidence from the client brief.
          </p>
        </div>
        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
            summary.overallClassification === 'significant_drift'
              ? 'border-red-500/40 bg-red-500/15 text-red-200'
              : summary.overallClassification === 'minor_drift'
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                : summary.overallClassification === 'insufficient_evidence'
                  ? 'border-slate-700 bg-slate-800 text-slate-300'
                  : 'border-teal-500/40 bg-teal-500/15 text-teal-200'
          }`}
        >
          {formatStatusLabel(
            summary.overallClassification as ScopeDriftStatus
          )}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3">
          <p className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
            Total Changes
          </p>
          <p className="mt-1 text-xl font-bold text-slate-50 tabular-nums">
            {summary.totalChanges}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3">
          <p className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
            Needs Review
          </p>
          <p className="mt-1 text-xl font-bold text-amber-400 tabular-nums">
            {summary.needsReviewCount}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3">
          <p className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
            Accepted
          </p>
          <p className="mt-1 text-xl font-bold text-teal-400 tabular-nums">
            {summary.acceptedCount}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3">
          <p className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
            Rejected
          </p>
          <p className="mt-1 text-xl font-bold text-red-400 tabular-nums">
            {summary.rejectedCount}
          </p>
        </div>
      </div>

      {changes.length === 0 ? (
        <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-8 text-center">
          <p className="text-xs text-slate-400 italic">
            No scope drift detected. The new client request aligns with the
            original baseline.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {changes.map((change: ScopeDriftChange) => (
            <DriftChangeItem
              key={change.id}
              change={change}
              requestId={requestId}
              onDecision={onDecision}
              onSendToImpactSimulator={onSendToImpactSimulator}
              onRequestClarification={onRequestClarification}
            />
          ))}
        </div>
      )}

      {reviewChanges.length > 0 && (
        <div className="mt-4 rounded-lg border border-slate-800 bg-[#080E1A] p-3">
          <p className="text-[10px] font-medium text-slate-400 mb-2">
            Actions for unreviewed changes:
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onDecision(reviewChanges[0].id, 'accepted')}
              className="min-h-[36px] rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400"
            >
              Accept {reviewChanges[0].id.slice(-4)}
            </button>
            <button
              type="button"
              onClick={() => onDecision(reviewChanges[0].id, 'rejected')}
              className="min-h-[36px] rounded-lg bg-red-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-red-400"
            >
              Reject {reviewChanges[0].id.slice(-4)}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

interface DriftChangeItemProps {
  change: ScopeDriftChange;
  requestId: string | null;
  onDecision: (changeId: string, status: ScopeDriftStatus) => void;
  onSendToImpactSimulator: (
    requestId: string,
    change: ScopeDriftChange
  ) => void;
  onRequestClarification: (
    requestId: string,
    change: ScopeDriftChange,
    question: string
  ) => void;
}

function DriftChangeItem({
  change,
  requestId,
  onDecision,
  onSendToImpactSimulator,
  onRequestClarification,
}: DriftChangeItemProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <article
      className={`rounded-xl border p-4 ${
        change.status === 'review'
          ? 'border-amber-500/40 bg-amber-950/10'
          : change.status === 'accepted'
            ? 'border-teal-500/40 bg-teal-950/15'
            : change.status === 'rejected'
              ? 'border-red-500/40 bg-red-950/15'
              : 'border-purple-500/40 bg-purple-950/15'
      }`}
    >
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold text-slate-200 tabular-nums">
            {change.id.slice(-6)}
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${formatStatusColor(
              change.status
            )}`}
          >
            {formatStatusLabel(change.status)}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="rounded-lg p-1.5 text-slate-500 hover:text-slate-200 hover:bg-slate-800/60"
          aria-label={expanded ? 'Collapse details' : 'Expand details'}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex items-start gap-2">
        <span className="font-mono text-xs font-bold text-slate-200 tabular-nums shrink-0">
          {change.changeType.replace(/_/g, ' ')}
        </span>
        <p className="text-sm text-slate-100 leading-relaxed flex-1">
          {change.description}
        </p>
      </div>

      {change.evidence.originalQuote && (
        <div className="mt-3 rounded-lg border border-slate-800 bg-[#080E1A] p-3">
          <p className="text-[10px] font-medium text-slate-400 mb-1">
            Evidence Comparison
          </p>
          <div className="space-y-2">
            <div className="flex items-start gap-2">
              <span className="text-[10px] font-medium text-teal-400 shrink-0">
                Original
              </span>
              <p className="text-xs text-slate-200 leading-relaxed">
                &ldquo;{change.evidence.originalQuote}&rdquo;
              </p>
            </div>
            {change.evidence.newStatement && (
              <div className="flex items-start gap-2">
                <span className="text-[10px] font-medium text-amber-400 shrink-0">
                  New Statement
                </span>
                <p className="text-xs text-slate-100 leading-relaxed">
                  {change.evidence.newStatement}
                </p>
              </div>
            )}
          </div>
          <p className="mt-1.5 text-[10px] text-slate-500">
            {change.evidence.reasoning}
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${formatEvidenceColor(
                change.evidence.confidence
              )}`}
            >
              {change.evidence.confidence} confidence
            </span>
            <span
              className={`text-[10px] ${
                change.evidence.verificationStatus === 'verified'
                  ? 'text-teal-400'
                  : change.evidence.verificationStatus === 'unverified'
                    ? 'text-amber-400'
                    : 'text-slate-500'
              }`}
            >
              {change.evidence.verificationStatus}
            </span>
          </div>
        </div>
      )}

      {expanded && (
        <div className="mt-3 rounded-lg border border-slate-800 bg-[#080E1A] p-3">
          <p className="text-[10px] font-medium text-slate-400 mb-2">
            Review Actions
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onDecision(change.id, 'accepted')}
              className="min-h-[36px] rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400"
            >
              <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
              Accept
            </button>
            <button
              type="button"
              onClick={() => onDecision(change.id, 'rejected')}
              className="min-h-[36px] rounded-lg bg-red-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-red-400"
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
              Reject
            </button>
            {change.clarificationQuestion && (
              <button
                type="button"
                onClick={() =>
                  onRequestClarification(
                    requestId!,
                    change,
                    change.clarificationQuestion ?? ''
                  )
                }
                className="min-h-[36px] rounded-lg bg-purple-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-purple-400"
              >
                <AlertTriangle className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                Clarify
              </button>
            )}
            <button
              type="button"
              onClick={() => onSendToImpactSimulator(requestId!, change)}
              className="min-h-[36px] rounded-lg border border-teal-500/40 bg-teal-500/15 px-3 py-1.5 text-xs font-semibold text-teal-300 hover:bg-teal-500/30"
            >
              <ArrowRight className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
              Impact Simulator
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

export function ScopeDriftDetector({
  requests,
  selectedRequestId,
  onSelectRequestId,
  onSendToImpactSimulator,
  onRequestClarification,
  onNavigate,
}: ScopeDriftDetectorProps) {
  const activeRequest = useMemo(
    () =>
      requests.find((r) => r.id === selectedRequestId) ??
      requests.find((r) => Boolean(r.extraction)) ??
      requests[0] ??
      null,
    [requests, selectedRequestId]
  );

  const [newRequest, setNewRequest] = useState('');
  const [result, setResult] = useState<ScopeDriftResult | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);

  const handleDetect = useCallback(() => {
    if (!activeRequest) return;
    if (!newRequest.trim()) return;

    setIsDetecting(true);
    const extraction = activeRequest.extraction ?? null;

    try {
      const driftResult = detectScopeDrift({
        requestId: activeRequest.id,
        projectName: activeRequest.projectName,
        originalBaselineRequest: activeRequest.originalRequest,
        originalExtraction: extraction,
        newClientRequest: newRequest,
      });
      setResult(driftResult);
    } catch {
      setResult(null);
    } finally {
      setIsDetecting(false);
    }
  }, [activeRequest, newRequest]);

  const handleDecision = useCallback(
    (changeId: string, status: ScopeDriftStatus) => {
      if (!result) return;
      setResult(applyScopeDriftDecision(result, { changeId, status }));
    },
    [result]
  );

  const handleNewRequestChange = useCallback((value: string) => {
    setNewRequest(value);
    setResult(null);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-50 sm:text-2xl">
            Scope Drift Detector
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Compare new client requests against the approved baseline to identify
            evidence-backed scope changes.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4">
          <BaselineSection request={activeRequest} />
        </div>

        <div className="lg:col-span-4">
          <NewRequestSection
            newRequest={newRequest}
            onNewRequestChange={handleNewRequestChange}
            onDetect={handleDetect}
            isDetecting={isDetecting}
          />
        </div>

        <div className="lg:col-span-4">
          {result ? (
            <DriftResultCard
              result={result}
              requestId={activeRequest?.id ?? null}
              onDecision={handleDecision}
              onSendToImpactSimulator={onSendToImpactSimulator}
              onRequestClarification={onRequestClarification}
            />
          ) : (
            <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-12 text-center">
              <p className="text-xs text-slate-400 italic">
                Paste a new client request and click &ldquo;Detect Scope Drift&rdquo;
                to begin analysis.
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
