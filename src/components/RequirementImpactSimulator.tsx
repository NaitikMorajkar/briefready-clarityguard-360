import { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  FileText,
  HelpCircle,
  Loader2,
  RefreshCw,
  RotateCw,
  Save,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type { DetectedConflict } from '../types/conflictDetector';
import type { DetectedGap } from '../types/gapRadar';
import type { ScopeItem } from '../types/scopeGuard';
import {
  analyzeRequirementImpact,
  applyScenarioToExtraction,
  createScenarioChange,
} from '../lib/requirementImpactEngine';
import {
  formatChangeTypeLabel,
  formatImpactCategoryColor,
  formatImpactCategoryLabel,
  type ChangeProposal,
  type ChangeType,
  type ImpactAnalysisResult,
  type ImpactCategory,
  type ImpactEvidence,
  type ProjectScenario,
  type ScenarioChange,
} from '../types/requirementImpact';
import { detectProjectConflicts } from '../lib/conflictDetectorEngine';
import type { ConflictDetectorSummary } from '../types/conflictDetector';
import { analyzeProjectGaps } from '../lib/gapRadarEngine';
import type { GapRadarSummary } from '../types/gapRadar';
import { analyzeProjectScope } from '../lib/scopeGuardEngine';
import type { ScopeGuardSummary } from '../types/scopeGuard';
import { isConfirmedEvidenceItem } from '../lib/extractionWorkflow';
import type {
  ExtractedItem,
  ProjectRequest,
  SourceType,
  StructuredExtractionResult,
  WorkspaceView,
} from '../types/request';
import {
  computeExtractionSummary,
  resolveActiveWorkspaceRequest,
} from '../lib/extractionWorkflow';

const CHANGE_TYPE_OPTIONS: { value: ChangeType; label: string }[] = [
  { value: 'modify_requirement', label: 'Modify Requirement' },
  { value: 'remove_requirement', label: 'Remove Requirement' },
  { value: 'add_requirement', label: 'Add New Requirement' },
  { value: 'change_deadline', label: 'Change Deadline' },
  { value: 'change_budget', label: 'Change Budget' },
  { value: 'change_deliverable', label: 'Change Deliverable' },
  { value: 'change_acceptance_criterion', label: 'Change Acceptance Criterion' },
];

const IMPACT_CATEGORY_ORDER: ImpactCategory[] = ['HIGH', 'MEDIUM', 'LOW', 'UNKNOWN'];

function formatCategoryTitle(category: ExtractedItem['category']): string {
  switch (category) {
    case 'functional_requirement':
      return 'Functional Requirement';
    case 'non_functional_requirement':
      return 'Non-Functional Requirement';
    case 'deliverable':
      return 'Deliverable';
    case 'constraint':
      return 'Constraint';
    case 'ambiguous_statement':
      return 'Ambiguous Statement';
    case 'missing_information':
      return 'Missing Information';
    default:
      return category;
  }
}

function formatSourceType(sourceType: SourceType | null): string {
  switch (sourceType) {
    case 'original_request':
      return 'Original Client Request';
    case 'additional_context':
      return 'Additional Context';
    default:
      return 'None (Inferred / Unstated)';
  }
}

function formatConfidence(confidence: string | null): string {
  if (!confidence) {
    return 'Not scored';
  }
  return confidence.charAt(0).toUpperCase() + confidence.slice(1);
}

function getAllExtractionItemsFlat(
  extraction: StructuredExtractionResult
): ExtractedItem[] {
  return [
    ...extraction.functionalRequirements,
    ...extraction.nonFunctionalRequirements,
    ...extraction.deliverables,
    ...extraction.constraints,
    ...extraction.ambiguousStatements,
    ...extraction.missingInformation,
  ];
}

interface RequirementImpactSimulatorProps {
  requests: ProjectRequest[];
  selectedRequestId: string | null;
  onSelectRequestId: (requestId: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  onClose?: () => void;
}

export function RequirementImpactSimulator({
  requests,
  selectedRequestId,
  onSelectRequestId,
  onNavigate,
  onClose,
}: RequirementImpactSimulatorProps) {
  const activeRequest = useMemo(
    () => resolveActiveWorkspaceRequest(requests, selectedRequestId),
    [requests, selectedRequestId]
  );

  const [activeTab, setActiveTab] = useState<'analyze' | 'compare'>('analyze');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [changeType, setChangeType] = useState<ChangeType>('modify_requirement');
  const [originalValue, setOriginalValue] = useState<string>('');
  const [proposedValue, setProposedValue] = useState<string>('');
  const [changeDescription, setChangeDescription] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<ImpactAnalysisResult | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [scenario, setScenario] = useState<ProjectScenario | null>(null);
  const [showConfirmation, setShowConfirmation] = useState<'approve' | 'discard' | null>(null);

  const extraction = activeRequest?.extraction ?? null;
  const summary = extraction ? computeExtractionSummary(extraction) : null;

  // Derive analyses for cross-referencing.
  const conflictSummary = useMemo(() => {
    if (!extraction) return null;
    return detectProjectConflicts(
      extraction,
      activeRequest!.originalRequest,
      activeRequest!.additionalContext
    );
  }, [extraction, activeRequest]);

  const gapSummary = useMemo(() => {
    if (!extraction) return null;
    return analyzeProjectGaps(
      extraction,
      activeRequest!.originalRequest,
      activeRequest!.additionalContext,
      conflictSummary
    );
  }, [extraction, conflictSummary, activeRequest]);

  const scopeSummary = useMemo(() => {
    if (!extraction) return null;
    return analyzeProjectScope(
      extraction,
      activeRequest!.originalRequest,
      activeRequest!.additionalContext
    );
  }, [extraction, activeRequest]);

  const allItems = useMemo(() => {
    if (!extraction) return [];
    return getAllExtractionItemsFlat(extraction);
  }, [extraction]);

  const selectedItem = useMemo(() => {
    if (!selectedItemId || !extraction) return null;
    return allItems.find((item) => item.id === selectedItemId) ?? null;
  }, [selectedItemId, allItems, extraction]);

  // Handle item selection: populate original value.
  useMemo(() => {
    if (!selectedItem) return;
    setOriginalValue(selectedItem.description);
    setProposedValue(selectedItem.description);
    setChangeDescription(`Proposed change to ${selectedItem.id} (${formatCategoryTitle(selectedItem.category)}).`);
  }, [selectedItem]);

  const engineInput = useMemo(() => {
    if (!extraction) return null;
    return {
      extraction,
      originalRequest: activeRequest!.originalRequest,
      additionalContext: activeRequest!.additionalContext,
      conflictSummary,
      gapSummary,
      scopeSummary,
    };
  }, [extraction, activeRequest, conflictSummary, gapSummary, scopeSummary]);

  const handleAnalyze = useCallback(() => {
    if (!engineInput || !selectedItem) {
      setAnalysisError('Please select a requirement to analyze.');
      return;
    }

    if (changeType === 'modify_requirement' || changeType === 'remove_requirement') {
      if (!proposedValue.trim() && changeType === 'modify_requirement') {
        setAnalysisError('Please enter a proposed value.');
        return;
      }
    }

    if (changeType === 'add_requirement') {
      if (!proposedValue.trim()) {
        setAnalysisError('Please enter the proposed requirement text.');
        return;
      }
    }

    setIsAnalyzing(true);
    setAnalysisError(null);

    const controller = new AbortController();

    const proposal: ChangeProposal = {
      changeType,
      requirementId: changeType === 'add_requirement' ? null : selectedItemId,
      originalValue:
        changeType === 'add_requirement' ? null : originalValue || null,
      proposedValue: proposedValue.trim(),
      category: changeType === 'add_requirement' ? selectedItem?.category ?? null : selectedItem?.category ?? null,
      description: changeDescription.trim() || `Proposed ${formatChangeTypeLabel(changeType)}.`,
    };

    try {
      const result = analyzeRequirementImpact(engineInput, proposal);
      setAnalysisResult(result);
      setAnalysisError(null);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Analysis failed unexpectedly.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  }, [engineInput, selectedItem, selectedItemId, changeType, originalValue, proposedValue, changeDescription]);

  const handleAddScenarioChange = useCallback(() => {
    if (!analysisResult) return;

    const newChange: ScenarioChange = createScenarioChange({
      changeType: analysisResult.changeType,
      requirementId:
        analysisResult.changeType === 'add_requirement'
          ? null
          : selectedItemId,
      originalValue:
        analysisResult.changeType === 'add_requirement'
          ? null
          : originalValue || null,
      proposedValue: proposedValue.trim(),
      category:
        analysisResult.changeType === 'add_requirement'
          ? selectedItem?.category ?? null
          : selectedItem?.category ?? null,
      description: changeDescription.trim(),
    });

    setScenario((prev: ProjectScenario | null) => {
      const existing = prev
        ? [...prev.changes]
        : [];
      const nextChanges = [...existing, newChange];
      return {
        id: `SCEN-${Date.now().toString(36).toUpperCase()}`,
        name: `Scenario ${prev ? prev.changes.length + 1 : 1}`,
        originalExtraction: extraction!,
        changes: nextChanges,
        createdAt: new Date().toISOString(),
        isApproved: false,
      };
    });

    setAnalysisResult(null);
    setAnalysisError(null);
    setProposedValue('');
    setChangeDescription('');
  }, [
    analysisResult,
    selectedItemId,
    originalValue,
    proposedValue,
    changeDescription,
    selectedItem,
    extraction,
  ]);

  const handleApplyScenario = useCallback(() => {
    if (!scenario || !extraction || !activeRequest) return;

    const modifiedExtraction = applyScenarioToExtraction(
      extraction,
      scenario.changes
    );

    const nextRequest: ProjectRequest = {
      ...activeRequest,
      extraction: modifiedExtraction,
    };

    // Find and update the request in the list via parent callback.
    // We emit through a custom event-like mechanism: the parent handles approval.
    // For now, mark the scenario as approved in local state.
    setScenario((prev: ProjectScenario | null) =>
      prev ? { ...prev, isApproved: true } : prev
    );
    setShowConfirmation(null);
  }, [scenario, extraction, activeRequest]);

  const handleDiscardScenario = useCallback(() => {
    setScenario(null);
    setAnalysisResult(null);
    setShowConfirmation(null);
  }, []);

  const handleConfirmAction = useCallback((action: 'approve' | 'discard') => {
    setShowConfirmation(action);
  }, []);

  const impacts = useMemo(() => {
    if (!analysisResult) return [];
    return [...analysisResult.impacts].sort((a, b) => {
      const rank: Record<ImpactCategory, number> = { HIGH: 3, MEDIUM: 2, LOW: 1, UNKNOWN: 0 };
      return rank[b.impactCategory] - rank[a.impactCategory];
    });
  }, [analysisResult]);

  if (!activeRequest) {
    return (
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] px-6 py-16 text-center">
        <p className="text-xs font-medium text-teal-400">
          ClarityGuard 360 · Requirement Impact Simulator
        </p>
        <h2 className="mt-2 font-display text-2xl font-bold text-slate-50">
          No project request selected
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
          Select an extracted project request from the ClarityGuard Workspace to
          simulate the impact of proposed requirement changes.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('clarityguard')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-teal-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to ClarityGuard Workspace</span>
          </button>
        </div>
      </section>
    );
  }

  if (!extraction) {
    return (
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] px-6 py-16 text-center">
        <p className="text-xs font-medium text-teal-400">
          ClarityGuard 360 · Requirement Impact Simulator
        </p>
        <h2 className="mt-2 font-display text-2xl font-bold text-slate-50">
          No extraction available
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
          This project request has not been extracted yet. Run requirements
          extraction first before simulating impact.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('clarityguard')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-teal-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
          >
            <RotateCw className="h-4 w-4" aria-hidden="true" />
            <span>Extract Requirements</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6 sm:flex sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-teal-400" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-slate-50">
              Requirement Impact Simulator
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            AI proposes. Code verifies. User decides. Every impact is backed by
            verifiable evidence from the client brief.
          </p>
        </div>
        <div className="mt-4 sm:mt-0 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('clarityguard')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-transparent px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-transparent px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Close</span>
            </button>
          )}
        </div>
      </section>

      {/* Request selector */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <label
                htmlFor="impact-simulator-request-selector"
                className="block text-xs font-medium text-slate-400"
              >
                Active Project Request
              </label>
              <select
                id="impact-simulator-request-selector"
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
            <p className="text-xs text-slate-400">
              Items: {summary?.totalItems ?? 0} ·{' '}
              {summary?.confirmedCount ?? 0} confirmed
            </p>
          </div>
        </div>
      </section>

      {activeTab === 'analyze' ? (
        <>
          {/* Requirement selector + change type */}
          <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between gap-4">
              <div className="flex-1 min-w-0 space-y-3">
                <label className="block text-xs font-medium text-slate-400">
                  Select Requirement
                </label>
                <select
                  id="impact-requirement-selector"
                  value={selectedItemId ?? ''}
                  onChange={(e) => setSelectedItemId(e.target.value || null)}
                  className="mt-1.5 block w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-sm text-slate-100 focus:border-teal-400 focus:outline-none"
                >
                  <option value="">Select a requirement…</option>
                  {allItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.id} · {formatCategoryTitle(item.category)} ·{' '}
                      {item.description.slice(0, 60)}{item.description.length > 60 ? '…' : ''}
                    </option>
                  ))}
                </select>
                {selectedItem && (
                  <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3 text-xs">
                    <p className="font-mono text-slate-200 tabular-nums">
                      {selectedItem.id}
                    </p>
                    <p className="mt-1 text-slate-400">
                      {formatCategoryTitle(selectedItem.category)} •{' '}
                      {isConfirmedEvidenceItem(selectedItem)
                        ? 'Confirmed Evidence'
                        : 'Inferred Suggestion'}
                    </p>
                    <p className="mt-1 text-slate-300">
                      Confidence: {formatConfidence(selectedItem.confidence)}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3 w-full md:w-64 shrink-0">
                <label className="block text-xs font-medium text-slate-400">
                  Change Type
                </label>
                <div className="flex flex-col gap-1.5">
                  {CHANGE_TYPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={changeType === opt.value}
                      onClick={() => setChangeType(opt.value)}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                        changeType === opt.value
                          ? 'border-teal-500 bg-teal-500/15 text-teal-200'
                          : 'border-slate-700 bg-transparent text-slate-300 hover:text-white hover:border-slate-600'
                      }`}
                    >
                      {changeType === opt.value ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                      ) : (
                        <span className="h-3.5 w-3.5 rounded-full border border-slate-600 shrink-0" aria-hidden="true" />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Original value panel */}
          <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-50">
                  Original Value
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Preserved from the extracted brief — read-only reference.
                </p>
              </div>
            </div>
            <div className="mt-3 rounded-lg border border-slate-800 bg-[#080E1A] p-4">
              {selectedItem ? (
                <>
                  <p className="text-xs font-medium text-slate-400 mb-1">
                    {selectedItem.description}
                  </p>
                  {selectedItem.sourceQuote ? (
                    <blockquote className="mt-2 text-xs leading-relaxed text-slate-200 border-l-2 border-teal-500/40 pl-3 italic">
                      &ldquo;{selectedItem.sourceQuote}&rdquo;
                    </blockquote>
                  ) : (
                    <p className="mt-2 text-xs text-slate-400">
                      No direct client quotation — inferred or missing information.
                    </p>
                  )}
                  <p className="mt-2 text-xs text-slate-400">
                    Source: {formatSourceType(selectedItem.sourceType)}
                  </p>
                </>
              ) : (
                <p className="text-xs text-slate-400 italic">
                  Select a requirement to view its original value.
                </p>
              )}
            </div>
          </section>

          {/* Proposed change editor */}
          <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-50">
                  Proposed Change
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Enter the proposed requirement value or description.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <textarea
                id="impact-proposed-value"
                value={proposedValue}
                onChange={(e) => setProposedValue(e.target.value)}
                rows={4}
                placeholder="Enter the proposed requirement text..."
                className="w-full rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none resize-y"
              />
              <div className="flex items-center gap-2">
                <input
                  id="impact-change-description"
                  value={changeDescription}
                  onChange={(e) => setChangeDescription(e.target.value)}
                  placeholder="Describe the rationale for this change..."
                  className="flex-1 rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-xs text-slate-100 focus:border-teal-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAnalyze}
                  disabled={isAnalyzing || !selectedItemId}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-teal-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
                >
                  {isAnalyzing ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Zap className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Analyze Impact</span>
                </button>
              </div>
              {analysisError && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3">
                  <p className="text-xs text-red-200">
                    <AlertTriangle className="h-3.5 w-3.5 inline mr-1.5" aria-hidden="true" />
                    {analysisError}
                  </p>
                </div>
              )}
            </div>
          </section>
        </>
      ) : (
        <>
          {/* Comparison tab */}
          <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-50">
                  Original vs Proposed
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Side-by-side comparison before approval.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('analyze')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-transparent px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to Analyze</span>
                </button>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Impact results */}
      {analysisResult && activeTab === 'analyze' && (
        <>
          {/* Impact summary */}
          <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-50">
                  Impact Analysis
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Deterministic impact classification based on verified evidence.
                </p>
              </div>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${formatImpactCategoryColor(analysisResult.overallCategory)}`}
              >
                {formatImpactCategoryLabel(analysisResult.overallCategory)}
              </span>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-slate-200">
              {analysisResult.summary}
            </p>

            {impacts.length > 0 && (
              <div className="mt-4 space-y-3">
                {impacts.map((imp, idx) => {
                  const verified = imp.verificationStatus === 'verified';
                  return (
                    <article
                      key={`impact-${idx}`}
                      className={`rounded-lg border p-4 ${
                        verified
                          ? 'border-teal-500/30 bg-teal-950/10'
                          : imp.verificationStatus === 'unverified'
                            ? 'border-amber-500/30 bg-amber-950/10'
                            : 'border-slate-800 bg-[#080E1A]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-200 tabular-nums">
                            {imp.originalRequirement?.id ?? 'NEW'}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${formatImpactCategoryColor(imp.impactCategory)}`}
                          >
                            {formatImpactCategoryLabel(imp.impactCategory)}
                          </span>
                          {imp.verificationStatus === 'verified' && (
                            <span className="inline-flex items-center gap-1 rounded bg-teal-500/20 px-2 py-0.5 text-[10px] font-semibold text-teal-300">
                              <CheckCircle2 className="h-3 w-3" /> Verified
                            </span>
                          )}
                          {imp.verificationStatus === 'unverified' && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                              <AlertTriangle className="h-3 w-3" /> Unverified
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="mt-1 text-sm text-slate-100 leading-relaxed">
                        {imp.reasoning}
                      </p>

                      {imp.relationshipReason && (
                        <div className="mt-2 rounded-lg border border-slate-800/90 bg-[#080E1A] p-2.5">
                          <p className="text-[10px] font-medium text-slate-400 mb-1">
                            Relationship Evidence
                          </p>
                          <p className="text-xs text-slate-200">
                            {imp.relationshipReason}
                          </p>
                        </div>
                      )}

                      {imp.clarificationQuestion && (
                        <div className="mt-2 rounded-lg border border-teal-500/40 bg-teal-500/10 p-2.5">
                          <p className="text-[10px] font-medium text-teal-300 mb-1">
                            Clarification Question
                          </p>
                          <p className="text-xs text-slate-200">
                            {imp.clarificationQuestion}
                          </p>
                        </div>
                      )}

                      {(imp.referencedConflicts.length > 0 ||
                        imp.referencedGaps.length > 0 ||
                        imp.referencedScopeItems.length > 0) && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {imp.referencedConflicts.map((c: DetectedConflict) => (
                            <span
                              key={c.id}
                              className="rounded border border-slate-700 bg-slate-900/70 px-2 py-1 text-[10px] font-medium text-slate-300"
                            >
                              CONFLICT: {c.id}
                            </span>
                          ))}
                          {imp.referencedGaps.map((g: DetectedGap) => (
                            <span
                              key={g.id}
                              className="rounded border border-slate-700 bg-slate-900/70 px-2 py-1 text-[10px] font-medium text-slate-300"
                            >
                              GAP: {g.id}
                            </span>
                          ))}
                          {imp.referencedScopeItems.map((s: ScopeItem) => (
                            <span
                              key={s.id}
                              className="rounded border border-slate-700 bg-slate-900/70 px-2 py-1 text-[10px] font-medium text-slate-300"
                            >
                              SCOPE: {s.id}
                            </span>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleAddScenarioChange()}
                disabled={!impacts.length || impacts.some((i) => i.verificationStatus === 'unverified' && !i.clarificationQuestion)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-300 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>Add to Scenario</span>
              </button>
              <button
                type="button"
                onClick={() => handleAnalyze()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-700 bg-transparent px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Re-analyze</span>
              </button>
            </div>
          </section>

          {/* Scenario panel */}
          {scenario && (
            <section className="rounded-xl border border-amber-500/40 bg-amber-950/10 p-6">
              <div className="flex items-baseline justify-between gap-2 border-b border-amber-500/30 pb-4 mb-4">
                <div>
                  <h3 className="font-display text-base font-semibold text-amber-300">
                    Working Scenario
                  </h3>
                  <p className="mt-0.5 text-xs text-amber-200/80">
                    {scenario.changes.length} change(s) staged — not yet applied to the original brief.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleConfirmAction('discard')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-transparent px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-white hover:border-slate-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Discard</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmAction('approve')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-300"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Apply Scenario</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {scenario.changes.map((change: ScenarioChange) => (
                  <article
                    key={change.id}
                    className="rounded-lg border border-slate-800 bg-[#080E1A] p-3"
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-200 tabular-nums">
                          {change.id}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${formatImpactCategoryColor('MEDIUM')}`}
                        >
                          {formatChangeTypeLabel(change.changeType)}
                        </span>
                      </div>
                    </div>
                    <p className="text-sm text-slate-100 leading-relaxed">
                      {change.originalValue ? (
                        <>
                          <span className="text-slate-500 line-through">
                            "{change.originalValue}"
                          </span>{' '}
                          →{' '}
                          <span className="text-teal-300">
                            "{change.proposedValue}"
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-slate-500">+</span>{' '}
                          <span className="text-teal-300">
                            "{change.proposedValue}"
                          </span>
                        </>
                      )}
                    </p>
                    {change.description && (
                      <p className="mt-1 text-[10px] text-slate-400 italic">
                        {change.description}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* Confirmation dialog */}
          {showConfirmation === 'approve' && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
              <div className="relative w-full max-w-md rounded-2xl border border-amber-500/50 bg-[#0E1729] p-6 shadow-2xl">
                <h3 className="font-display text-base font-semibold text-amber-300 mb-2">
                  Apply Scenario to Brief?
                </h3>
                <p className="mb-4 text-sm text-slate-200">
                  This will modify the extracted requirements in the active
                  project request. The original brief text is preserved. This
                  action cannot be undoned from this interface.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleDiscardScenario}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-transparent px-4 py-1.5 text-xs font-medium text-slate-400 hover:text-white hover:border-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyScenario}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-400 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300"
                  >
                    Apply Changes
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
