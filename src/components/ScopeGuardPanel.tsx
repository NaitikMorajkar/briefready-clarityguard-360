import { useState, useMemo } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Quote,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  ScopeClassification,
  ScopeGuardSummary,
  ScopeItem,
  ScopeSeverity,
} from '../types/scopeGuard.ts';

interface ScopeGuardPanelProps {
  summary: ScopeGuardSummary;
  projectName: string;
}

type ClassificationFilter = 'all' | ScopeClassification;

function formatClassificationLabel(classification: ScopeClassification): string {
  switch (classification) {
    case 'in_scope':
      return 'In Scope';
    case 'out_of_scope':
      return 'Out of Scope';
    case 'needs_clarification':
      return 'Needs Clarification';
    case 'scope_creep_risk':
      return 'Scope Creep Risk';
  }
}

function getClassificationBadgeStyles(classification: ScopeClassification): string {
  switch (classification) {
    case 'in_scope':
      return 'border-teal-500/40 bg-teal-500/15 text-teal-200';
    case 'out_of_scope':
      return 'border-red-500/40 bg-red-500/15 text-red-200';
    case 'needs_clarification':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-200';
    case 'scope_creep_risk':
      return 'border-purple-500/40 bg-purple-500/15 text-purple-200';
  }
}

function getSeverityBadgeStyles(severity: ScopeSeverity): string {
  switch (severity) {
    case 'critical':
      return 'border-red-500/40 bg-red-500/15 text-red-200';
    case 'high':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-200';
    case 'medium':
      return 'border-teal-500/40 bg-teal-500/15 text-teal-200';
    case 'low':
      return 'border-slate-700 bg-slate-800 text-slate-300';
  }
}

function formatSourceType(sourceType: ScopeItem['sourceType']): string {
  switch (sourceType) {
    case 'original_request':
      return 'Original Client Request';
    case 'additional_context':
      return 'Additional Context';
    default:
      return 'Inferred / Unspecified Source';
  }
}

export function ScopeGuardPanel({ summary, projectName }: ScopeGuardPanelProps) {
  const [filter, setFilter] = useState<ClassificationFilter>('all');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());

  const filteredItems = useMemo(() => {
    if (filter === 'all') {
      return summary.items;
    }
    return summary.items.filter((item) => item.classification === filter);
  }, [summary.items, filter]);

  const toggleItem = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const allCollapsed =
    filteredItems.length > 0 && filteredItems.every((item) => collapsedIds.has(item.id));

  const toggleAll = () => {
    if (allCollapsed) {
      setCollapsedIds(new Set());
    } else {
      setCollapsedIds(new Set(filteredItems.map((item) => item.id)));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Overview */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-teal-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-slate-50">
                ClarityGuard 360 · Scope Guard
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Enforcing scope boundaries, tracking agreed deliverables, and isolating creep risks for{' '}
              <span className="font-medium text-slate-200">{projectName}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-xs font-medium text-slate-300">
              <span className="font-mono font-bold text-teal-300 tabular-nums">
                {summary.totalItems}
              </span>{' '}
              {summary.totalItems === 1 ? 'Boundary Item' : 'Boundary Items'}
            </span>
          </div>
        </div>

        {/* Scope Metrics Grid */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-teal-500/30 bg-teal-950/20 p-3.5">
            <div className="flex items-center justify-between text-xs font-medium text-teal-300">
              <span>In Scope</span>
              <CheckCircle2 className="h-4 w-4 text-teal-400" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-teal-200 tabular-nums">
              {summary.inScopeCount}
            </p>
          </div>

          <div className="rounded-lg border border-red-500/30 bg-red-950/20 p-3.5">
            <div className="flex items-center justify-between text-xs font-medium text-red-300">
              <span>Out of Scope</span>
              <Ban className="h-4 w-4 text-red-400" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-red-200 tabular-nums">
              {summary.outOfScopeCount}
            </p>
          </div>

          <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3.5">
            <div className="flex items-center justify-between text-xs font-medium text-amber-300">
              <span>Needs Clarification</span>
              <HelpCircle className="h-4 w-4 text-amber-400" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-amber-200 tabular-nums">
              {summary.needsClarificationCount}
            </p>
          </div>

          <div className="rounded-lg border border-purple-500/30 bg-purple-950/20 p-3.5">
            <div className="flex items-center justify-between text-xs font-medium text-purple-300">
              <span>Scope Creep Risk</span>
              <ShieldAlert className="h-4 w-4 text-purple-400" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-purple-200 tabular-nums">
              {summary.scopeCreepRiskCount}
            </p>
          </div>
        </div>

        {/* Filters and Expand/Collapse Controls */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-400 mr-1">Filter by Classification:</span>
            {(['all', 'in_scope', 'out_of_scope', 'needs_clarification', 'scope_creep_risk'] as const).map((cls) => {
              const count =
                cls === 'all'
                  ? summary.totalItems
                  : cls === 'in_scope'
                    ? summary.inScopeCount
                    : cls === 'out_of_scope'
                      ? summary.outOfScopeCount
                      : cls === 'needs_clarification'
                        ? summary.needsClarificationCount
                        : summary.scopeCreepRiskCount;

              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setFilter(cls)}
                  className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filter === cls
                      ? 'bg-teal-500 text-slate-950 font-semibold'
                      : 'border border-slate-700 bg-[#080E1A] text-slate-300 hover:text-white'
                  }`}
                >
                  {cls === 'all' ? 'All Items' : formatClassificationLabel(cls)} ({count})
                </button>
              );
            })}
          </div>

          {filteredItems.length > 0 && (
            <button
              type="button"
              onClick={toggleAll}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#080E1A] px-3 py-1 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white"
            >
              {allCollapsed ? (
                <>
                  <ChevronDown className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
                  <span>Expand All</span>
                </>
              ) : (
                <>
                  <ChevronUp className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>Collapse All</span>
                </>
              )}
            </button>
          )}
        </div>
      </section>

      {/* Items List */}
      {filteredItems.length === 0 ? (
        <section className="rounded-xl border border-slate-800 bg-[#0E1729] px-6 py-12 text-center">
          <h3 className="font-display text-base font-semibold text-slate-100">
            No scope items found matching filter
          </h3>
          <p className="mt-1 text-sm text-slate-400">
            No project scope boundaries match the filter &ldquo;{filter}&rdquo;.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {filteredItems.map((item) => {
            const isCollapsed = collapsedIds.has(item.id);

            return (
              <article
                key={item.id}
                className="rounded-xl border border-slate-800 bg-[#0E1729] p-5 space-y-4 transition-colors hover:border-slate-700"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-teal-400 tabular-nums">
                        {item.id}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${getClassificationBadgeStyles(
                          item.classification
                        )}`}
                      >
                        {formatClassificationLabel(item.classification)}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider ${getSeverityBadgeStyles(
                          item.severity
                        )}`}
                      >
                        {item.severity} severity
                      </span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-slate-50">
                      {item.title}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    aria-expanded={!isCollapsed}
                    aria-label={isCollapsed ? `Expand details for ${item.id}` : `Collapse details for ${item.id}`}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-700 bg-[#080E1A] px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white shrink-0"
                  >
                    {isCollapsed ? (
                      <>
                        <span>Details</span>
                        <ChevronDown className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        <span>Hide</span>
                        <ChevronUp className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>

                <p className={`text-sm leading-relaxed text-slate-300 ${isCollapsed ? 'line-clamp-2' : ''}`}>
                  {item.description}
                </p>

                {/* Expandable Breakdown Details */}
                {!isCollapsed && (
                  <div className="space-y-4 pt-1">
                    {/* Source Evidence Quote */}
                    {item.sourceQuote && (
                      <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3.5 space-y-1">
                        <p className="text-xs font-semibold text-teal-300 flex items-center gap-1.5">
                          <Quote className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Verbatim Evidence Quote ({formatSourceType(item.sourceType)})</span>
                        </p>
                        <blockquote className="text-xs leading-relaxed text-slate-200">
                          &ldquo;{item.sourceQuote}&rdquo;
                        </blockquote>
                      </div>
                    )}

                    {/* Explanation & Potential Impact */}
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-4 space-y-1.5">
                        <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                          <span>Scope Explanation</span>
                        </p>
                        <p className="text-xs leading-relaxed text-slate-300">
                          {item.explanation}
                        </p>
                      </div>

                      <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-4 space-y-1.5">
                        <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                          <ShieldAlert className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                          <span>Potential Project Impact</span>
                        </p>
                        <p className="text-xs leading-relaxed text-slate-300">
                          {item.potentialImpact}
                        </p>
                      </div>
                    </div>

                    {/* Recommended Action */}
                    <div className="rounded-lg border border-teal-500/30 bg-teal-950/15 p-4 space-y-1.5">
                      <p className="text-xs font-semibold text-teal-300 flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Recommended Scope Action</span>
                      </p>
                      <p className="text-xs font-medium text-slate-100">
                        {item.recommendedAction}
                      </p>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
