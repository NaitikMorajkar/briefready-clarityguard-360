import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Quote,
  ShieldCheck,
  X,
} from 'lucide-react';
import { isConfirmedEvidenceItem } from '../lib/extractionWorkflow';
import type {
  ConfidenceLevel,
  ExtractedItem,
  SourceReference,
  SourceType,
  StructuredExtractionResult,
} from '../types/request';

interface EvidenceTraceModalProps {
  item: ExtractedItem | null;
  extraction: StructuredExtractionResult | null;
  originalRequest: string;
  additionalContext?: string;
  onClose: () => void;
}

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
      return 'None (Inferred / Unstated)';
  }
}

export function EvidenceTraceModal({
  item,
  extraction,
  originalRequest,
  additionalContext,
  onClose,
}: EvidenceTraceModalProps) {
  if (!item || !extraction) {
    return null;
  }

  const isConfirmed = isConfirmedEvidenceItem(item);
  const isInferred = item.epistemicStatus === 'inferred';
  const hasValidQuote =
    typeof item.sourceQuote === 'string' && item.sourceQuote.trim().length > 0;

  // Find matching source references referencing this item ID
  const matchingReferences: SourceReference[] = extraction.sourceReferences.filter(
    (ref) => ref.itemIds?.includes(item.id)
  );

  const targetSourceText =
    item.sourceType === 'original_request'
      ? originalRequest
      : item.sourceType === 'additional_context'
        ? (additionalContext ?? '')
        : '';

  // Highlight snippet in target source text if quote exists
  let quoteStartIndex = -1;
  if (hasValidQuote && targetSourceText) {
    quoteStartIndex = targetSourceText.indexOf(item.sourceQuote as string);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="evidence-trace-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-800 bg-[#0E1729] p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-teal-400 tabular-nums">
                {item.id}
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="text-xs font-medium text-slate-300">
                {formatCategoryTitle(item.category)}
              </span>
            </div>
            <h2
              id="evidence-trace-title"
              className="mt-1 font-display text-lg font-bold text-slate-50"
            >
              ClarityGuard 360 · Evidence Trace
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close evidence trace modal"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Content Body */}
        <div className="mt-5 space-y-5 text-sm">
          {/* Epistemic Status & Confidence Badge */}
          <div className="flex flex-wrap items-center gap-3">
            {isConfirmed ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-500/40 bg-teal-500/15 px-3 py-1 text-xs font-semibold text-teal-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
                <span>Explicit Evidence (Confirmed)</span>
              </span>
            ) : isInferred ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200">
                <HelpCircle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>Inferred Suggestion (Not Client-Confirmed)</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>Unconfirmed Statement</span>
              </span>
            )}

            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900/70 px-3 py-1 text-xs font-medium text-slate-300">
              <ShieldCheck className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
              <span>Confidence: {formatConfidence(item.confidence)}</span>
            </span>

            {matchingReferences.length > 0 && (
              <span className="font-mono text-xs font-medium text-slate-400 tabular-nums">
                Linked Ref: {matchingReferences.map((r) => r.id).join(', ')}
              </span>
            )}
          </div>

          {/* Description */}
          <div className="rounded-xl border border-slate-800 bg-[#080E1A] p-4">
            <p className="text-xs font-medium text-slate-400">Extracted Description</p>
            <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-100">
              {item.description}
            </p>
          </div>

          {/* Source Lineage & Quotation Verification */}
          <div className="rounded-xl border border-slate-800 bg-[#080E1A] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-teal-300 flex items-center gap-1.5">
                <Quote className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Source Container: {formatSourceType(item.sourceType)}</span>
              </p>
              {hasValidQuote && quoteStartIndex !== -1 && (
                <span className="font-mono text-[11px] font-medium text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded">
                  Verbatim Match Verified ✓
                </span>
              )}
            </div>

            {hasValidQuote ? (
              <div className="space-y-2">
                <blockquote className="rounded-lg border border-teal-500/30 bg-teal-950/25 p-3 text-xs leading-relaxed text-slate-200">
                  &ldquo;{item.sourceQuote}&rdquo;
                </blockquote>

                {quoteStartIndex !== -1 ? (
                  <div className="text-xs text-slate-400 space-y-1">
                    <p className="font-medium text-slate-300">Found in source text at position {quoteStartIndex}:</p>
                    <div className="rounded border border-slate-800 bg-slate-950 p-2 font-mono text-[11px] text-slate-300 overflow-x-auto max-h-24">
                      {targetSourceText}
                    </div>
                  </div>
                ) : (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-lg border border-red-500/35 bg-red-500/10 p-2.5 text-xs text-red-200"
                  >
                    <AlertTriangle className="h-4 w-4 text-red-400 shrink-0" aria-hidden="true" />
                    <span>Warning: Quoted text could not be found verbatim in the declared source container.</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs text-slate-400">
                <p>No direct client quotation attached (inferred suggestion or missing information gap).</p>
              </div>
            )}
          </div>

          {/* Source References list if any */}
          {matchingReferences.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-[#080E1A] p-4 space-y-2">
              <p className="text-xs font-semibold text-slate-300">Source Reference Anchors</p>
              <ul className="space-y-2">
                {matchingReferences.map((ref) => (
                  <li key={ref.id} className="rounded border border-slate-800 bg-slate-900/70 p-2.5 text-xs">
                    <span className="font-mono font-bold text-teal-300">{ref.id}</span> ({formatSourceType(ref.sourceType)}):
                    <blockquote className="mt-1 text-slate-200">&ldquo;{ref.quote}&rdquo;</blockquote>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="mt-6 flex items-center justify-end border-t border-slate-800 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center rounded-lg bg-teal-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
          >
            Close Trace
          </button>
        </div>
      </div>
    </div>
  );
}
