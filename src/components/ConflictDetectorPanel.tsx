import { useState, useMemo } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  HelpCircle,
  ShieldAlert,
  Sparkles,
   Swords,
} from 'lucide-react';
import type {
  ConflictDetectorSummary,
  ConflictSeverity,
  DetectedConflict,
} from '../types/conflictDetector';

interface ConflictDetectorPanelProps {
  summary: ConflictDetectorSummary;
  projectName: string;
}

type SeverityFilter = 'all' | ConflictSeverity;

function formatSeverityLabel(severity: ConflictSeverity): string {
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

function getSeverityBadgeStyles(severity: ConflictSeverity): string {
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

export function ConflictDetectorPanel({
  summary,
  projectName,
}: ConflictDetectorPanelProps) {
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');

  const filteredConflicts = useMemo(() => {
    if (severityFilter === 'all') {
      return summary.conflicts;
    }
    return summary.conflicts.filter((c) => c.severity === severityFilter);
  }, [summary.conflicts, severityFilter]);

  return (
    <div className="space-y-6">
      {/* Header & Summary */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Swords className="h-5 w-5 text-amber-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-slate-50">
                ClarityGuard 360 · Conflict Detector
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Identifying contradictory deadlines, budget ceilings, scope rules, and technical requirements in{' '}
              <span className="font-medium text-slate-200">{projectName}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-xs font-medium text-slate-300">
              <span className="font-mono font-bold text-amber-300 tabular-nums">
                {summary.totalConflicts}
              </span>{' '}
              {summary.totalConflicts === 1 ? 'Conflict Detected' : 'Conflicts Detected'}
            </span>
          </div>
        </div>

        {/* Severity Metrics Grid */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-red-500/30 bg-red-950/20 p-3.5">
            <div className="flex items-center justify-between text-xs font-medium text-red-300">
              <span>Critical Conflicts</span>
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
                ? summary.totalConflicts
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
                    ? 'bg-amber-400 text-slate-950 font-semibold'
                    : 'border border-slate-700 bg-[#080E1A] text-slate-300 hover:text-white'
                }`}
              >
                {sev.charAt(0).toUpperCase() + sev.slice(1)} ({count})
              </button>
            );
          })}
        </div>
      </section>

      {/* Conflicts List */}
      {filteredConflicts.length === 0 ? (
        <section className="rounded-xl border border-slate-800 bg-[#0E1729] px-6 py-12 text-center">
          <h3 className="font-display text-base font-semibold text-slate-100">
            No conflicts found matching filter
          </h3>
          <p className="mt-1 text-sm text-slate-400">
            No project conflicts match the severity filter &ldquo;{severityFilter}&rdquo;.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {filteredConflicts.map((conflict) => (
            <article
              key={conflict.id}
              className="rounded-xl border border-slate-800 bg-[#0E1729] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-amber-400 tabular-nums">
                      {conflict.id}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${getSeverityBadgeStyles(
                        conflict.severity
                      )}`}
                    >
                      {formatSeverityLabel(conflict.severity)} Severity
                    </span>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className="text-xs uppercase tracking-wider text-slate-400">
                      {conflict.category} Conflict
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-50">
                    {conflict.title}
                  </h3>
                </div>
              </div>

              {/* Conflicting Statements Comparison */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-red-500/30 bg-red-950/15 p-3.5 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-red-300">
                    Conflicting Statement A
                  </p>
                  <blockquote className="text-xs leading-relaxed text-slate-200">
                    &ldquo;{conflict.firstStatement}&rdquo;
                  </blockquote>
                </div>

                <div className="rounded-lg border border-red-500/30 bg-red-950/15 p-3.5 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-red-300">
                    Conflicting Statement B
                  </p>
                  <blockquote className="text-xs leading-relaxed text-slate-200">
                    &ldquo;{conflict.secondStatement}&rdquo;
                  </blockquote>
                </div>
              </div>

              {/* Explanation & Potential Impact */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-4 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    <span>Why They Conflict</span>
                  </p>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {conflict.explanation}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-4 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <ShieldAlert className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                    <span>Potential Project Impact</span>
                  </p>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {conflict.potentialImpact}
                  </p>
                </div>
              </div>

              {/* Clarification Question */}
              <div className="rounded-lg border border-amber-500/30 bg-amber-950/15 p-4 space-y-1.5">
                <p className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Recommended Client Clarification Question</span>
                </p>
                <p className="text-xs font-medium text-slate-100">
                  {conflict.clarificationQuestion}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
