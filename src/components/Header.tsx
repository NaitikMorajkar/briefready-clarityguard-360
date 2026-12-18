import { AlertCircle, CheckCircle2, Menu, Plus, RefreshCw } from 'lucide-react';
import type { HealthCheckOutcome } from '../api/health';
import type { WorkspaceView } from '../types/request';

interface HeaderProps {
  title: string;
  description: string;
  activeView: WorkspaceView;
  healthOutcome: HealthCheckOutcome | null;
  isCheckingHealth: boolean;
  onOpenHealthModal: () => void;
  onOpenMobileSidebar: () => void;
  onNavigateNewRequest: () => void;
  onNavigateToScopeDrift?: () => void;
}

export function Header({
  title,
  description,
  activeView,
  healthOutcome,
  isCheckingHealth,
  onOpenHealthModal,
  onOpenMobileSidebar,
  onNavigateNewRequest,
  onNavigateToScopeDrift,
}: HeaderProps) {
  const renderConnectionBadge = () => {
    if (isCheckingHealth && !healthOutcome) {
      return (
        <>
          <RefreshCw className="h-3.5 w-3.5 animate-spin text-teal-400 shrink-0" aria-hidden="true" />
          <span className="text-slate-300">Checking</span>
        </>
      );
    }

    if (healthOutcome?.ok) {
      return (
        <>
          <CheckCircle2 className="h-3.5 w-3.5 text-teal-400 shrink-0" aria-hidden="true" />
          <span className="text-teal-300">Connected</span>
        </>
      );
    }

    return (
      <>
        <AlertCircle className="h-3.5 w-3.5 text-red-400 shrink-0" aria-hidden="true" />
        <span className="text-red-300">Disconnected</span>
      </>
    );
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#080E1A]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Open navigation menu"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#0E1729] text-slate-200 hover:border-slate-700 hover:text-white lg:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="min-w-0">
            <h1 className="font-display text-sm font-semibold tracking-tight text-slate-50 sm:text-lg truncate">
              {title}
            </h1>
            <p className="hidden sm:block text-xs text-slate-400 truncate">
              {description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenHealthModal}
            aria-label="Inspect backend health status"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-800 bg-[#0E1729] px-3 py-2 text-xs font-medium transition-colors duration-150 hover:border-slate-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
          >
            {renderConnectionBadge()}
            {healthOutcome?.ok && (
              <span className="hidden md:inline font-mono text-[11px] text-slate-400 tabular-nums">
                · {healthOutcome.latencyMs}ms
              </span>
            )}
          </button>

          {activeView !== 'new-request' && (
            <button
              type="button"
              onClick={onNavigateNewRequest}
              className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-teal-500 px-3.5 py-2 text-sm font-semibold text-slate-950 transition-colors duration-150 hover:bg-teal-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Create New Request</span>
            </button>
          )}

          <button
            type="button"
            onClick={onNavigateToScopeDrift}
            className="min-h-[36px] rounded-lg border border-slate-700 bg-transparent px-3 py-1.5 text-xs font-medium text-teal-400 hover:border-teal-500 hover:text-teal-300 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
          >
            Scope Drift
          </button>
        </div>
      </div>
    </header>
  );
}
