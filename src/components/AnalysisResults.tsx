import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  FilePlus2,
  HelpCircle,
  History,
  Loader2,
  Quote,
  RotateCw,
  Save as SaveIcon,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { ExtractRequestFailure } from '../api/extraction';
import {
  computeExtractionSummary,
  isConfirmedEvidenceItem,
  resolveActiveWorkspaceRequest,
  type ExtractionSuccessNotice,
} from '../lib/extractionWorkflow';
import { getFirstConfirmedItem } from '../lib/evidenceTrace';
import type {
  ConfidenceLevel,
  ExtractedItem,
  ProjectRequest,
  SourceType,
  StructuredExtractionResult,
  WorkspaceView,
} from '../types/request';
import { EvidenceTraceModal } from './EvidenceTraceModal';
import { GapRadarPanel } from './GapRadarPanel';
import { analyzeProjectGaps } from '../lib/gapRadarEngine';
import { ConflictDetectorPanel } from './ConflictDetectorPanel';
import { detectProjectConflicts } from '../lib/conflictDetectorEngine';
import { ScopeGuardPanel } from './ScopeGuardPanel';
import { analyzeProjectScope } from '../lib/scopeGuardEngine';
import { ClientReviewPanel } from './ClientReviewPanel';
import { ClarificationWorkspacePanel } from './ClarificationWorkspacePanel';
import { ReadinessAndExportPanel } from './ReadinessAndExportPanel';
import { SignOffPanel } from './SignOffPanel';
import { compileComprehensiveProjectReport } from '../lib/projectReport';
import type { SignOffRecord } from '../types/signOff';

interface AnalysisResultsProps {
  requests: ProjectRequest[];
  selectedRequestId: string | null;
  onSelectRequestId: (requestId: string) => void;
  extractingIds: string[];
  extractionErrors: Record<string, ExtractRequestFailure>;
  successNotice: ExtractionSuccessNotice | null;
  onDismissSuccessNotice: () => void;
  onDismissExtractionError: (requestId: string) => void;
  onExtractRequest: (request: ProjectRequest) => void;
  onOpenRequestDetail: (request: ProjectRequest) => void;
  onNavigate: (view: WorkspaceView) => void;
  onUpdateSignOff?: (requestId: string, signOff: SignOffRecord) => void;
  onSaveToVault?: (
    request: ProjectRequest,
    extraction: StructuredExtractionResult | null,
    signOffRecord: SignOffRecord | null,
    approvedScenario: unknown | null
  ) => void;
}

type EpistemicFilter = 'all' | 'confirmed' | 'inferred';

interface CategorySectionConfig {
  id: string;
  number: string;
  title: string;
  description: string;
  getItems: (extraction: StructuredExtractionResult) => ExtractedItem[];
}

const EXTRACTION_SECTIONS: CategorySectionConfig[] = [
  {
    id: 'functional-requirements',
    number: '01',
    title: 'Functional Requirements',
    description: 'User capabilities, workflows, and behaviors requested for the system.',
    getItems: (ext) => ext.functionalRequirements,
  },
  {
    id: 'non-functional-requirements',
    number: '02',
    title: 'Non-Functional Requirements',
    description: 'Performance, security, reliability, accessibility, and operational qualities.',
    getItems: (ext) => ext.nonFunctionalRequirements,
  },
  {
    id: 'deliverables',
    number: '03',
    title: 'Deliverables',
    description: 'Concrete artifacts, software modules, or documentation outputs named in the brief.',
    getItems: (ext) => ext.deliverables,
  },
  {
    id: 'constraints',
    number: '04',
    title: 'Constraints',
    description: 'Timeline, budget, technical stack, compliance, or operational boundaries.',
    getItems: (ext) => ext.constraints,
  },
  {
    id: 'ambiguous-statements',
    number: '05',
    title: 'Ambiguous Statements',
    description: 'Vague or open-ended phrasing in the brief requiring stakeholder clarification.',
    getItems: (ext) => ext.ambiguousStatements,
  },
  {
    id: 'missing-information',
    number: '06',
    title: 'Missing Information',
    description: 'Critical details absent from both the original request and additional context.',
    getItems: (ext) => ext.missingInformation,
  },
];

function formatDateTime(isoString: string): string {
  return new Date(isoString).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatConfidence(confidence: ConfidenceLevel | null): string {
  if (!confidence) {
    return 'Not scored';
  }
  return confidence.charAt(0).toUpperCase() + confidence.slice(1);
}

function formatSourceType(sourceType: SourceType): string {
  switch (sourceType) {
    case 'original_request':
      return 'Original Client Request';
    case 'additional_context':
      return 'Additional Context';
    default:
      return 'None (Not stated directly in sources)';
  }
}

function filterItemsByEpistemic(
  items: ExtractedItem[],
  filter: EpistemicFilter
): ExtractedItem[] {
  if (filter === 'all') {
    return items;
  }
  if (filter === 'confirmed') {
    return items.filter(isConfirmedEvidenceItem);
  }
  return items.filter((item) => !isConfirmedEvidenceItem(item));
}

export function AnalysisResults({
  requests,
  selectedRequestId,
  onSelectRequestId,
  extractingIds,
  extractionErrors,
  successNotice,
  onDismissSuccessNotice,
  onDismissExtractionError,
  onExtractRequest,
  onOpenRequestDetail,
  onNavigate,
  onUpdateSignOff,
  onSaveToVault,
}: AnalysisResultsProps) {
  const [epistemicFilter, setEpistemicFilter] = useState<EpistemicFilter>('all');
  const [traceModalItem, setTraceModalItem] = useState<ExtractedItem | null>(null);
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<
    | 'extraction'
    | 'gap-radar'
    | 'conflict-detector'
    | 'scope-guard'
    | 'clarification-workspace'
    | 'client-review'
    | 'sign-off'
    | 'readiness-export'
  >('extraction');

  const activeRequest = useMemo(
    () => resolveActiveWorkspaceRequest(requests, selectedRequestId),
    [requests, selectedRequestId]
  );

  const conflictSummary = useMemo(() => {
    if (!activeRequest?.extraction) {
      return null;
    }
    return detectProjectConflicts(
      activeRequest.extraction,
      activeRequest.originalRequest,
      activeRequest.additionalContext
    );
  }, [activeRequest]);

  const gapSummary = useMemo(() => {
    if (!activeRequest?.extraction) {
      return null;
    }
    return analyzeProjectGaps(
      activeRequest.extraction,
      activeRequest.originalRequest,
      activeRequest.additionalContext,
      conflictSummary
    );
  }, [activeRequest, conflictSummary]);

  const scopeSummary = useMemo(() => {
    if (!activeRequest?.extraction) {
      return null;
    }
    return analyzeProjectScope(
      activeRequest.extraction,
      activeRequest.originalRequest,
      activeRequest.additionalContext
    );
  }, [activeRequest]);

  const projectReport = useMemo(() => {
    if (!activeRequest?.extraction || !gapSummary || !conflictSummary || !scopeSummary) {
      return null;
    }
    return compileComprehensiveProjectReport(
      activeRequest,
      activeRequest.extraction,
      gapSummary,
      conflictSummary,
      scopeSummary,
      activeRequest.signOffRecord
    );
  }, [activeRequest, gapSummary, conflictSummary, scopeSummary]);

  if (!activeRequest) {
    return (
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] px-6 py-16 text-center">
        <p className="text-xs font-medium text-teal-400">
          ClarityGuard 360 · AI proposes. Code verifies. User decides.
        </p>
        <h2 className="mt-2 font-display text-2xl font-bold text-slate-50">
          No saved requests available for extraction
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
          Capture an unedited client brief first. Once saved, you can extract structured
          requirements and verify every statement against verbatim client quotations here.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('new-request')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-teal-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            <span>+ Create New Request</span>
          </button>
        </div>
      </section>
    );
  }

  const isExtracting = extractingIds.includes(activeRequest.id);
  const activeError = extractionErrors[activeRequest.id];
  const extraction = activeRequest.extraction;
  const summary = extraction ? computeExtractionSummary(extraction) : null;
  const showSuccessBanner =
    successNotice !== null && successNotice.requestId === activeRequest.id;

  return (
    <div className="space-y-6">
      {/* Request Selector & Workspace Header */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-xs font-medium text-teal-400">
              ClarityGuard 360 · AI proposes. Code verifies. User decides.
            </p>

            <div className="max-w-xl">
              <label
                htmlFor="clarityguard-request-selector"
                className="block text-xs font-medium text-slate-400"
              >
                Active Project Request
              </label>
              <select
                id="clarityguard-request-selector"
                value={activeRequest.id}
                onChange={(e) => onSelectRequestId(e.target.value)}
                className="mt-1.5 block w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-sm text-slate-100 focus:border-teal-400 focus:outline-none"
              >
                {requests.map((req) => (
                  <option key={req.id} value={req.id}>
                    {req.projectName} ({req.id}) —{' '}
                    {req.extraction ? 'Extracted' : 'Awaiting extraction'}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
              <span className="font-mono text-slate-200 tabular-nums">
                {activeRequest.id}
              </span>
              <span aria-hidden="true">·</span>
              <span>Client: {activeRequest.clientName || 'Not specified'}</span>
              <span aria-hidden="true">·</span>
              <span>Status: {activeRequest.status}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenRequestDetail(activeRequest)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-teal-500/60 hover:text-teal-300 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span>Inspect Original Brief</span>
            </button>

            <button
              type="button"
              onClick={() => onExtractRequest(activeRequest)}
              disabled={isExtracting}
              aria-label={
                extraction
                  ? `Re-extract requirements for ${activeRequest.projectName}`
                  : `Extract requirements for ${activeRequest.projectName}`
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-teal-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
            >
              {isExtracting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : extraction ? (
                <RotateCw className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {isExtracting
                  ? 'Extracting...'
                  : extraction
                    ? 'Re-extract'
                    : 'Extract Requirements'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-700 bg-transparent px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
            >
              <History className="h-4 w-4" aria-hidden="true" />
              <span>Request History</span>
            </button>
          </div>
        </div>
      </section>

      {/* Success Feedback Banner */}
      {showSuccessBanner && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-500/40 bg-teal-500/10 px-5 py-4"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 text-teal-400 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-teal-200">
                Requirements extracted and evidence-verified
              </p>
              <p className="mt-0.5 text-xs text-slate-300">
                Completed for{' '}
                <span className="font-medium text-slate-100">
                  {successNotice.projectName}
                </span>{' '}
                at{' '}
                <span className="font-mono tabular-nums">
                  {formatDateTime(successNotice.extractedAt)}
                </span>
                . Confirmed quotes are separated from inferred suggestions below.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismissSuccessNotice}
            aria-label="Dismiss extraction success notice"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-teal-200 hover:bg-teal-500/20 hover:text-white shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Error Feedback Banner */}
      {activeError && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-500/10 px-5 py-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <AlertCircle
                className="mt-0.5 h-5 w-5 text-red-400 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-red-200">
                  Extraction could not be completed
                </p>
                <p className="mt-1 text-xs leading-relaxed text-red-200/90">
                  {activeError.message}
                </p>
                {activeError.details && activeError.details.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-red-300/90">
                    {activeError.details.slice(0, 3).map((detail, idx) => (
                      <li key={`${detail.code}-${idx}`}>
                        {detail.itemId ? `${detail.itemId}: ` : ''}
                        {detail.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onExtractRequest(activeRequest)}
                disabled={isExtracting}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-500/15 px-3.5 py-1.5 text-xs font-semibold text-red-100 hover:bg-red-500/25 disabled:opacity-60 whitespace-nowrap"
              >
                Retry Extraction
              </button>
              <button
                type="button"
                onClick={() => onDismissExtractionError(activeRequest.id)}
                aria-label="Dismiss extraction error"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-red-300 hover:bg-red-500/20 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Loading State when no previous extraction exists */}
      {isExtracting && !extraction ? (
        <section
          role="status"
          className="rounded-xl border border-slate-800 bg-[#0E1729] px-6 py-14 text-center"
        >
          <Loader2
            className="mx-auto h-8 w-8 animate-spin text-teal-400"
            aria-hidden="true"
          />
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-100">
            Extracting structured requirements
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Sending the verbatim brief and separate context to the server and verifying
            every direct quotation against the original source text.
          </p>
        </section>
      ) : !extraction || !summary ? (
        /* Honest Empty State when request has no extraction yet */
        <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6 sm:p-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-xl font-bold text-slate-50">
              No extraction recorded for {activeRequest.projectName}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              This project brief is saved locally and awaiting extraction. Run{' '}
              <span className="font-semibold text-teal-300">Extract Requirements</span> to
              extract functional requirements, non-functional requirements, deliverables,
              constraints, ambiguities, and missing information—verified against verbatim
              client statements.
            </p>
          </div>

          <div className="mt-6 rounded-lg border border-slate-800 bg-[#080E1A] p-4">
            <p className="text-xs font-medium text-slate-400">
              Saved Original Client Request (Unedited Preview)
            </p>
            <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
              {activeRequest.originalRequest}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onExtractRequest(activeRequest)}
              disabled={isExtracting}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-teal-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Extract Requirements</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0"
            >
              <span>Select a Different Saved Request</span>
            </button>
          </div>
        </section>
      ) : (
        /* Populated Structured Extraction & Gap Radar View */
        <>
          {/* Workspace View Switcher Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-4">
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('extraction')}
              className={`min-h-[40px] rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                activeWorkspaceTab === 'extraction'
                  ? 'bg-teal-500 text-slate-950'
                  : 'border border-slate-700 bg-[#0E1729] text-slate-300 hover:text-white'
              }`}
            >
              Structured Extraction ({summary.totalItems} items)
            </button>
            <button
              type="button"
              onClick={() => {
                const extraction = activeRequest.extraction;
                if (!extraction) {
                  return;
                }
                const confirmedItem = getFirstConfirmedItem(extraction);
                if (confirmedItem) {
                  setTraceModalItem(confirmedItem);
                }
              }}
              className="min-h-[40px] rounded-lg border border-slate-700 bg-[#0E1729] px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white transition-colors"
            >
              Evidence Trace
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('gap-radar')}
              className={`min-h-[40px] rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                activeWorkspaceTab === 'gap-radar'
                  ? 'bg-teal-500 text-slate-950'
                  : 'border border-slate-700 bg-[#0E1729] text-slate-300 hover:text-white'
              }`}
            >
              Gap Radar ({gapSummary?.totalGaps ?? 0} gaps)
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('conflict-detector')}
              className={`min-h-[40px] rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                activeWorkspaceTab === 'conflict-detector'
                  ? 'bg-amber-400 text-slate-950'
                  : 'border border-slate-700 bg-[#0E1729] text-slate-300 hover:text-white'
              }`}
            >
              Conflict Detector ({conflictSummary?.totalConflicts ?? 0} conflicts)
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('scope-guard')}
              className={`min-h-[40px] rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                activeWorkspaceTab === 'scope-guard'
                  ? 'bg-teal-500 text-slate-950'
                  : 'border border-slate-700 bg-[#0E1729] text-slate-300 hover:text-white'
              }`}
            >
              Scope Guard ({scopeSummary?.totalItems ?? 0} items)
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('clarification-workspace')}
              className={`min-h-[40px] rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                activeWorkspaceTab === 'clarification-workspace'
                  ? 'bg-amber-400 text-slate-950'
                  : 'border border-slate-700 bg-[#0E1729] text-slate-300 hover:text-white'
              }`}
            >
              Clarifications ({summary?.ambiguousAndMissingCount ?? 0} items)
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('client-review')}
              className={`min-h-[40px] rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                activeWorkspaceTab === 'client-review'
                  ? 'bg-teal-500 text-slate-950'
                  : 'border border-slate-700 bg-[#0E1729] text-slate-300 hover:text-white'
              }`}
            >
              Client Review
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('sign-off')}
              className={`min-h-[40px] rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                activeWorkspaceTab === 'sign-off'
                  ? 'bg-teal-500 text-slate-950'
                  : 'border border-slate-700 bg-[#0E1729] text-slate-300 hover:text-white'
              }`}
            >
              Sign-Off (
              {activeRequest.signOffRecord?.status === 'approved'
                ? 'Approved'
                : activeRequest.signOffRecord?.status === 'rejected'
                  ? 'Rejected'
                  : activeRequest.signOffRecord?.status === 'changes_requested'
                    ? 'Changes Req.'
                    : 'Pending'}
              )
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('readiness-export')}
              className={`min-h-[40px] rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                activeWorkspaceTab === 'readiness-export'
                  ? 'bg-teal-500 text-slate-950'
                  : 'border border-slate-700 bg-[#0E1729] text-slate-300 hover:text-white'
              }`}
            >
              Final Report ({projectReport?.readiness.readinessScore ?? 0}/100)
            </button>

            {onSaveToVault && activeRequest.extraction && (
              <button
                type="button"
                onClick={() =>
                  onSaveToVault?.(
                    activeRequest,
                    activeRequest.extraction ?? null,
                    activeRequest.signOffRecord ?? null,
                    activeRequest.approvedScenario ?? null
                  )
                }
                className={`min-h-[40px] rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                  'bg-amber-500 text-slate-950 hover:bg-amber-400'
                }`}
              >
                <SaveIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Save to Vault
              </button>
            )}
          </div>

          {activeWorkspaceTab === 'gap-radar' && gapSummary ? (
            <GapRadarPanel summary={gapSummary} projectName={activeRequest.projectName} />
          ) : activeWorkspaceTab === 'conflict-detector' && conflictSummary ? (
            <ConflictDetectorPanel summary={conflictSummary} projectName={activeRequest.projectName} />
          ) : activeWorkspaceTab === 'scope-guard' && scopeSummary ? (
            <ScopeGuardPanel summary={scopeSummary} projectName={activeRequest.projectName} />
          ) : activeWorkspaceTab === 'clarification-workspace' && gapSummary && conflictSummary && scopeSummary ? (
            <ClarificationWorkspacePanel
              gapSummary={gapSummary}
              conflictSummary={conflictSummary}
              scopeSummary={scopeSummary}
              resolvedClarificationIds={
                activeRequest.signOffRecord?.resolvedClarificationIds ?? []
              }
              onAnswersChange={(answers) => {
                // Answers are kept in component session state; no DB persistence per MVP
              }}
              onResolvedChange={(resolvedIds) => {
                if (activeRequest.signOffRecord) {
                  const updatedSignOff = {
                    ...activeRequest.signOffRecord,
                    resolvedClarificationIds: resolvedIds,
                  };
                  onUpdateSignOff?.(activeRequest.id, updatedSignOff);
                }
              }}
            />
          ) : activeWorkspaceTab === 'client-review' && projectReport ? (
            <ClientReviewPanel
              report={projectReport}
              onUpdateSignOff={(signOff) => onUpdateSignOff?.(activeRequest.id, signOff)}
            />
          ) : activeWorkspaceTab === 'sign-off' && projectReport ? (
            <SignOffPanel
              report={projectReport}
              onUpdateSignOff={(signOff) => onUpdateSignOff?.(activeRequest.id, signOff)}
            />
          ) : activeWorkspaceTab === 'readiness-export' && projectReport ? (
            <ReadinessAndExportPanel
              report={projectReport}
              onNavigateToReview={() => setActiveWorkspaceTab('client-review')}
            />
          ) : (
            <>
              {/* Real Extracted Item Counts (No invented scores) */}
              <section aria-label="Extraction item summary">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-[#0E1729] p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-400">
                    Confirmed Evidence
                  </p>
                  <ShieldCheck className="h-4 w-4 text-teal-400" aria-hidden="true" />
                </div>
                <p className="mt-2.5 font-display text-3xl font-bold text-slate-50 tabular-nums">
                  {summary.confirmedCount}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Explicit items backed by verbatim quotes
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0E1729] p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-400">
                    Inferred Suggestions
                  </p>
                  <HelpCircle className="h-4 w-4 text-amber-400" aria-hidden="true" />
                </div>
                <p className="mt-2.5 font-display text-3xl font-bold text-slate-50 tabular-nums">
                  {summary.inferredCount}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Unconfirmed observations needing review
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0E1729] p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-400">
                    Ambiguities &amp; Gaps
                  </p>
                  <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden="true" />
                </div>
                <p className="mt-2.5 font-display text-3xl font-bold text-slate-50 tabular-nums">
                  {summary.ambiguousAndMissingCount}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Unclear phrasing and missing details
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0E1729] p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-400">
                    Verified Source Quotes
                  </p>
                  <Quote className="h-4 w-4 text-teal-400" aria-hidden="true" />
                </div>
                <p className="mt-2.5 font-display text-3xl font-bold text-slate-50 tabular-nums">
                  {summary.sourceReferenceCount}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Direct references anchored in brief
                </p>
              </div>
            </div>
          </section>

          {/* Metadata + Epistemic Filter Controls */}
          <section className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-[#0E1729] p-5 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
              <span>
                Extracted{' '}
                <span className="font-mono text-slate-200 tabular-nums">
                  {formatDateTime(extraction.extractedAt)}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Provider:{' '}
                <span className="text-slate-200">
                  {extraction.provider} ({extraction.model})
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Total items:{' '}
                <span className="font-mono text-slate-200 tabular-nums">
                  {summary.totalItems}
                </span>
              </span>
            </div>

            <div
              role="group"
              aria-label="Filter items by evidence status"
              className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#080E1A] p-1"
            >
              <button
                type="button"
                onClick={() => setEpistemicFilter('all')}
                className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  epistemicFilter === 'all'
                    ? 'bg-teal-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                All Items ({summary.totalItems})
              </button>
              <button
                type="button"
                onClick={() => setEpistemicFilter('confirmed')}
                className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  epistemicFilter === 'confirmed'
                    ? 'bg-teal-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Confirmed Evidence ({summary.confirmedCount})
              </button>
              <button
                type="button"
                onClick={() => setEpistemicFilter('inferred')}
                className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  epistemicFilter === 'inferred'
                    ? 'bg-amber-400 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Inferred &amp; Unconfirmed ({summary.totalItems - summary.confirmedCount})
              </button>
            </div>
          </section>

          {/* Six Structured Requirement Categories */}
          <div className="space-y-6">
            {EXTRACTION_SECTIONS.map((section) => {
              const rawItems = section.getItems(extraction);
              const visibleItems = filterItemsByEpistemic(rawItems, epistemicFilter);

              return (
                <section
                  key={section.id}
                  aria-labelledby={`${section.id}-heading`}
                  className="rounded-xl border border-slate-800 bg-[#0E1729] p-6"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 pb-4">
                    <div>
                      <h2
                        id={`${section.id}-heading`}
                        className="font-display text-lg font-semibold text-slate-50"
                      >
                        {section.number}. {section.title}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {section.description}
                      </p>
                    </div>
                    <p className="font-mono text-xs text-slate-300 tabular-nums shrink-0">
                      {visibleItems.length} of {rawItems.length}{' '}
                      {rawItems.length === 1 ? 'item' : 'items'}
                    </p>
                  </div>

                  {visibleItems.length === 0 ? (
                    <p className="pt-4 text-sm text-slate-400">
                      {rawItems.length === 0
                        ? `No ${section.title.toLowerCase()} were extracted from this brief.`
                        : `No ${section.title.toLowerCase()} match the active filter.`}
                    </p>
                  ) : (
                    <div className="mt-4 space-y-4">
                      {visibleItems.map((item) => {
                        const isConfirmed = isConfirmedEvidenceItem(item);
                        const isInferred = item.epistemicStatus === 'inferred';

                        return (
                          <article
                            key={item.id}
                            className={`rounded-lg border p-4 sm:p-5 ${
                              isConfirmed
                                ? 'border-slate-800 bg-[#0A1120]'
                                : 'border-amber-500/35 bg-amber-950/15'
                            }`}
                          >
                            {/* Unboxed Metadata Line */}
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                              <span className="font-mono font-semibold text-slate-200 tabular-nums">
                                {item.id}
                              </span>
                              <span aria-hidden="true" className="text-slate-600">
                                ·
                              </span>
                              {isConfirmed ? (
                                <span className="inline-flex items-center gap-1.5 font-medium text-teal-300">
                                  <CheckCircle2
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>Confirmed Evidence (Explicit)</span>
                                </span>
                              ) : isInferred ? (
                                <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
                                  <HelpCircle
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    Inferred Suggestion (Not Client-Confirmed)
                                  </span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
                                  <AlertTriangle
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>Unconfirmed Statement</span>
                                </span>
                              )}
                              <span aria-hidden="true" className="text-slate-600">
                                ·
                              </span>
                              <span className="text-slate-400">
                                Confidence:{' '}
                                <span className="text-slate-200">
                                  {formatConfidence(item.confidence)}
                                </span>
                              </span>
                            </div>

                            {/* Description */}
                            <p className="mt-2.5 text-sm font-medium leading-relaxed text-slate-100">
                              {item.description}
                            </p>

                            {/* Source Quotation & Type */}
                            <div className="mt-3 rounded-lg border border-slate-800/90 bg-[#080E1A] px-3.5 py-2.5">
                              <p className="text-xs font-medium text-slate-400">
                                Source:{' '}
                                <span className="text-slate-200">
                                  {formatSourceType(item.sourceType)}
                                </span>
                              </p>
                              {item.sourceQuote ? (
                                <blockquote className="mt-1.5 text-xs leading-relaxed text-slate-200">
                                  &ldquo;{item.sourceQuote}&rdquo;
                                </blockquote>
                              ) : (
                                <p className="mt-1.5 text-xs text-slate-400">
                                  No direct client quotation — inferred or identified as
                                  missing information.
                                </p>
                              )}
                            </div>

                            <div className="mt-3 flex items-center justify-end">
                              <button
                                type="button"
                                onClick={() => setTraceModalItem(item)}
                                aria-label={`Trace evidence for ${item.id}`}
                                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-teal-500/40 bg-teal-500/10 px-3 py-1.5 text-xs font-medium text-teal-200 transition-colors hover:border-teal-400 hover:bg-teal-500/20 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
                              >
                                <Quote className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Trace Evidence</span>
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          {/* Preserved Source Text Reference */}
          <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
            <div className="border-b border-slate-800 pb-4">
              <h2 className="font-display text-base font-semibold text-slate-50">
                Preserved Source Texts (Read-Only Reference)
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Every confirmed quotation above is verified verbatim against these
                unmodified intake fields.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-4">
                <p className="text-xs font-semibold text-teal-300">
                  Original Client Request
                </p>
                <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-200">
                  {activeRequest.originalRequest}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-4">
                <p className="text-xs font-semibold text-slate-300">
                  Additional Context
                </p>
                <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-300">
                  {activeRequest.additionalContext || 'No additional context provided.'}
                </p>
              </div>
            </div>

            <p className="mt-4 text-xs text-slate-400">
              Note: Automated Conflict Detector, Gap Radar, and Scope Guard engines will
              build on these verified extracted items in upcoming milestones.
            </p>
          </section>
        </>
      )}
      </>
      )}

      <EvidenceTraceModal
        item={traceModalItem}
        extraction={extraction ?? null}
        originalRequest={activeRequest.originalRequest}
        additionalContext={activeRequest.additionalContext}
        onClose={() => setTraceModalItem(null)}
      />
    </div>
  );
}
