import { useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { HealthCheckOutcome } from '../api/health';
import type { WorkspaceView } from '../types/request';
import { Header } from './Header';
import { HealthStatusCard } from './HealthStatusCard';
import { Sidebar } from './Sidebar';

interface LayoutProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  pageTitle: string;
  pageDescription: string;
  requestCount: number;
  healthOutcome: HealthCheckOutcome | null;
  isCheckingHealth: boolean;
  onRefreshHealth: () => void;
  children: ReactNode;
}

export function Layout({
  activeView,
  onSelectView,
  pageTitle,
  pageDescription,
  requestCount,
  healthOutcome,
  isCheckingHealth,
  onRefreshHealth,
  children,
}: LayoutProps) {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isHealthModalOpen, setIsHealthModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#080E1A] text-slate-100 flex">
      <Sidebar
        activeView={activeView}
        onSelectView={onSelectView}
        requestCount={requestCount}
        healthOutcome={healthOutcome}
        isCheckingHealth={isCheckingHealth}
        onOpenHealthModal={() => setIsHealthModalOpen(true)}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      <div className="flex flex-1 flex-col min-w-0">
        <Header
          title={pageTitle}
          description={pageDescription}
          activeView={activeView}
          healthOutcome={healthOutcome}
          isCheckingHealth={isCheckingHealth}
          onOpenHealthModal={() => setIsHealthModalOpen(true)}
          onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
          onNavigateNewRequest={() => onSelectView('new-request')}
        />

        <main className="flex-1">
          <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
            {children}
          </div>
        </main>

        <footer className="border-t border-slate-800/80 bg-[#080E1A]">
          <div className="mx-auto flex max-w-6xl flex-col gap-1.5 px-4 py-4 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <span>BriefReady · ClarityGuard 360 · Clarity Before Commitment.</span>
            <span>AI proposes. Code verifies. User decides.</span>
          </div>
        </footer>
      </div>

      {/* Backend Health Diagnostics Modal */}
      {isHealthModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Backend Connection Diagnostics"
        >
          <div
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs"
            onClick={() => setIsHealthModalOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg">
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => setIsHealthModalOpen(false)}
                aria-label="Close health diagnostics"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-800 bg-[#0E1729] text-slate-300 hover:border-slate-700 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <HealthStatusCard
              outcome={healthOutcome}
              isChecking={isCheckingHealth}
              onRefresh={onRefreshHealth}
            />
          </div>
        </div>
      )}
    </div>
  );
}
