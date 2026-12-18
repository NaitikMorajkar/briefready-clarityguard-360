import { useState, useMemo } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  HelpCircle,
  Radar,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { DetectedGap, GapRadarSummary, GapSeverity } from '../types/gapRadar';
import { computeGapPriority } from '../lib/gapRadarEngine';

interface GapRadarPanelProps {
  summary: GapRadarSummary;
  projectName: string;
}

type SeverityFilter = 'all' | GapSeverity;

function formatSeverityLabel(severity: GapSeverity): string {
  switch (severity) {
    case 'critical':
      return 'Critical';
    case 'high':
      return 'High';
    case 'medium':
      return 'Medium';
    case 'low':
      return 'Low';
  }
}

function getSeverityBadgeStyles(severity: GapSeverity): string {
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

export function GapRadarPanel({ summary, projectName }: GapRadarPanelProps) {
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');

  const filteredGaps = useMemo(() => {
    if (severityFilter === 'all') {
      return summary.gaps;
    }
    return summary.gaps.filter((gap) => gap.severity === severityFilter);
  }, [summary.gaps, severityFilter]);

  const priorityGaps = useMemo(() => {
    return [...summary.gaps]
      .sort((a, b) => (b.priorityScore ?? 0) - (a.priorityScore ?? 0))
      .slice(0, 5);
  }, [summary.gaps]);

  return (
    <div className="space-y-6">
      {/* Header & Overview */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Radar className="h-5 w-5 text-teal-400 animate-pulse" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-slate-50">
                ClarityGuard 360 · Gap Radar
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Detecting missing project deadlines, budget parameters, technical specifications, and scoping gaps for{' '}
              <span className="font-medium text-slate-200">{projectName}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-xs font-medium text-slate-300">
              <span className="font-mono font-bold text-teal-300 tabular-nums">
                {summary.totalGaps}
              </span>{' '}
              {summary.totalGaps === 1 ? 'Gap Detected' : 'Gaps Detected'}
            </span>
          </div>
        </div>

        {/* Severity Metrics Grid */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-red-500/30 bg-red-950/20 p-3.5">
            <div className="flex items-center justify-between text-xs font-medium text-red-300">
              <span>Critical Gaps</span>
              <ShieldAlert className="h-4 w-4 text-red-400" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-red-200 tabular-nums">
              {summary.criticalCount}
            </p>
          </div>

          <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3.5">
            <div className="flex items-center justify-between text-xs font-medium text-amber-300">
              <span>High Severity</span>
              <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-amber-200 tabular-nums">
              {summary.highCount}
            </p>
          </div>

          <div className="rounded-lg border border-teal-500/30 bg-teal-950/20 p-3.5">
            <div className="flex items-center justify-between text-xs font-medium text-teal-300">
              <span>Medium Severity</span>
              <HelpCircle className="h-4 w-4 text-teal-400" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-teal-200 tabular-nums">
              {summary.mediumCount}
            </p>
          </div>

          <div className="rounded-lg border border-slate-700 bg-slate-900/60 p-3.5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-400">
              <span>Low Severity</span>
              <AlertCircle className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-slate-200 tabular-nums">
              {summary.lowCount}
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-4">
          <span className="text-xs font-medium text-slate-400 mr-2">Filter by Severity:</span>
          {(['all', 'critical', 'high', 'medium', 'low'] as const).map((sev) => {
            const count =
              sev === 'all'
                ? summary.totalGaps
                : sev === 'critical'
                  ? summary.criticalCount
                  : sev === 'high'
                    ? summary.highCount
                    : sev === 'medium'
                      ? summary.mediumCount
                      : summary.lowCount;

            return (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  severityFilter === sev
                    ? 'bg-teal-500 text-slate-950 font-semibold'
                    : 'border border-slate-700 bg-[#080E1A] text-slate-300 hover:text-white'
                }`}
              >
                {sev.charAt(0).toUpperCase() + sev.slice(1)} ({count})
              </button>
            );
          })}
        </div>
      </section>

      {/* Top Priority Gaps */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-slate-50">
              Top Priority Gaps
            </h3>
          </div>
          <p className="text-xs text-slate-400">
            Ranked by priority score (severity × category × confidence × conflict cross-reference).
          </p>
        </div>
        <div className="space-y-3">
          {priorityGaps.length === 0 ? (
            <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-6 text-center text-sm text-slate-400">
              No priority gaps identified.
            </div>
          ) : (
            priorityGaps.map((gap) => (
              <article
                key={gap.id}
                className="rounded-lg border border-slate-800 bg-[#080E1A] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-teal-400 tabular-nums">
                      {gap.id}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${getSeverityBadgeStyles(
                        gap.severity
                      )}`}
                    >
                      {formatSeverityLabel(gap.severity)}
                    </span>
                    <span
                      className="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium text-slate-400 border-slate-700 bg-slate-900/70"
                    >
                      Priority: {gap.priorityScore ?? 0}/100
                    </span>
                  </div>
                  <span
                    className={`text-xs uppercase tracking-wider text-slate-400`}
                  >
                    {gap.category.replace('_', ' ')}
                  </span>
                </div>
                <h4 className="mt-1 font-display text-sm font-semibold text-slate-50">
                  {gap.title}
                </h4>
                <p className="text-xs leading-relaxed text-slate-300">
                  {gap.description}
                </p>
              </article>
            ))
          )}
        </div>
      </section>

      {/* Gaps List */}
      {filteredGaps.length === 0 ? (
        <section className="rounded-xl border border-slate-800 bg-[#0E1729] px-6 py-12 text-center">
          <h3 className="font-display text-base font-semibold text-slate-100">
            No gaps found matching filter
          </h3>
          <p className="mt-1 text-sm text-slate-400">
            No project gaps match the severity filter &ldquo;{severityFilter}&rdquo;.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {filteredGaps.map((gap) => (
            <article
              key={gap.id}
              className="rounded-xl border border-slate-800 bg-[#0E1729] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-teal-400 tabular-nums">
                      {gap.id}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${getSeverityBadgeStyles(
                        gap.severity
                      )}`}
                    >
                      {formatSeverityLabel(gap.severity)} Severity
                    </span>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className="text-xs uppercase tracking-wider text-slate-400">
                      {gap.category.replace('_', ' ')}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-50">
                    {gap.title}
                  </h3>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-slate-300">
                {gap.description}
              </p>

              {/* Impact Rationale */}
              <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-4 space-y-1.5">
                <p className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Why It Matters (Impact Rationale)</span>
                </p>
                <p className="text-xs leading-relaxed text-slate-200">
                  {gap.impactRationale}
                </p>
              </div>

              {/* Clarification Questions */}
              {gap.clarificationQuestions.length > 0 && (
                <div className="rounded-lg border border-teal-500/30 bg-teal-950/15 p-4 space-y-2">
                  <p className="text-xs font-semibold text-teal-300 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Recommended Client Clarification Questions</span>
                  </p>
                  <ul className="space-y-1.5 list-disc list-inside text-xs text-slate-200 leading-relaxed">
                    {gap.clarificationQuestions.map((q, idx) => (
                      <li key={idx}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
