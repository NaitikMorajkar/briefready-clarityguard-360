import { ArrowRight, Clock, FilePlus2, FolderOpen, Layers } from 'lucide-react';
import { REQUEST_STATUS, type ProjectRequest, type WorkspaceView } from '../types/request';

interface DashboardProps {
  requests: ProjectRequest[];
  onNavigate: (view: WorkspaceView) => void;
  onOpenRequest: (request: ProjectRequest) => void;
}

function formatDate(isoString: string): string {
  return new Date(isoString).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function isCreatedWithinLast7Days(isoString: string): boolean {
  const createdMs = new Date(isoString).getTime();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  return Date.now() - createdMs <= sevenDaysMs;
}

export function Dashboard({
  requests,
  onNavigate,
  onOpenRequest,
}: DashboardProps) {
  const totalRequests = requests.length;
  const recentlyCreatedCount = requests.filter((req) =>
    isCreatedWithinLast7Days(req.createdAt)
  ).length;
  const readyForAnalysisCount = requests.filter(
    (req) => req.status === REQUEST_STATUS.SAVED_AWAITING_ANALYSIS
  ).length;

  const recentRequests = requests.slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Welcome & Quick Action */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6 sm:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-teal-400">
              ClarityGuard 360 · Clarity Before Commitment.
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl [text-wrap:balance]">
              Welcome to BriefReady
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-300 sm:text-base">
              Turn unclear project requests into structured, evidence-backed briefs.
            </p>
            <p className="mt-2 text-xs font-medium text-slate-400">
              Core principle: AI proposes. Code verifies. User decides.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('new-request')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-teal-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors duration-150 hover:bg-teal-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
            >
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              <span>+ Create New Request</span>
            </button>
          </div>
        </div>
      </section>

      {/* Overview Metrics derived strictly from saved request state */}
      <section aria-label="Request overview metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-[#0E1729] p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-400">Total Requests</p>
              <Layers className="h-4 w-4 text-teal-400" aria-hidden="true" />
            </div>
            <p className="mt-3 font-display text-3xl font-bold text-slate-50 tabular-nums">
              {totalRequests}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Saved in local browser storage
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0E1729] p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-400">Recently Created</p>
              <Clock className="h-4 w-4 text-teal-400" aria-hidden="true" />
            </div>
            <p className="mt-3 font-display text-3xl font-bold text-slate-50 tabular-nums">
              {recentlyCreatedCount}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Captured within the last 7 days
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0E1729] p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-400">
                Requests Ready for Analysis
              </p>
              <FolderOpen className="h-4 w-4 text-teal-400" aria-hidden="true" />
            </div>
            <p className="mt-3 font-display text-3xl font-bold text-slate-50 tabular-nums">
              {readyForAnalysisCount}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Saved and awaiting ClarityGuard engines
            </p>
          </div>
        </div>
      </section>

      {/* Recent Requests */}
      <section
        aria-labelledby="recent-requests-heading"
        className="rounded-xl border border-slate-800 bg-[#0E1729]"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-6 py-4">
          <div>
            <h3
              id="recent-requests-heading"
              className="font-display text-base font-semibold text-slate-50"
            >
              Recent Requests
            </h3>
            <p className="text-xs text-slate-400">
              Latest project intake records captured in this workspace
            </p>
          </div>

          {requests.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-teal-400 hover:text-teal-300 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {recentRequests.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="font-display text-base font-semibold text-slate-200">
              No project requests yet
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
              Capture an unedited client request first to preserve original wording before
              running requirements analysis.
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => onNavigate('new-request')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors duration-150 hover:bg-teal-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                <span>+ Create New Request</span>
              </button>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-slate-800/80">
            {recentRequests.map((req) => (
              <li
                key={req.id}
                className="flex flex-col gap-3 px-6 py-4 transition-colors duration-150 hover:bg-slate-800/30 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-100 truncate">
                    {req.projectName}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                    <span className="font-mono tabular-nums">{req.id}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatDate(req.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-teal-300">{req.status}</span>
                  </div>
                </div>

                <div className="shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenRequest(req)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors duration-150 hover:border-teal-500/60 hover:text-teal-300 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
                  >
                    <span>Open</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
