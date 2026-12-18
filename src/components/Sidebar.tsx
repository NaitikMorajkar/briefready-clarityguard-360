import {
  AlertCircle,
  CheckCircle2,
  FilePlus2,
  FileText,
  History,
  LayoutDashboard,
  RefreshCw,
  ShieldCheck,
  User,
  Zap,
  X,
} from 'lucide-react';
import type { HealthCheckOutcome } from '../api/health';
import type { WorkspaceView } from '../types/request';

interface SidebarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  requestCount: number;
  healthOutcome: HealthCheckOutcome | null;
  isCheckingHealth: boolean;
  onOpenHealthModal: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigateToScopeDrift?: () => void;
}

interface NavItem {
  id: WorkspaceView;
  label: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'new-request', label: 'New Request', icon: FilePlus2 },
  { id: 'history', label: 'Request History', icon: History },
  { id: 'clarityguard', label: 'ClarityGuard Workspace', icon: ShieldCheck },
  { id: 'impact-simulator', label: 'Impact Simulator', icon: Zap },
  { id: 'vault', label: 'Project Vault', icon: User },
  { id: 'scope-drift', label: 'Scope Drift Detector', icon: FileText },
];

export function Sidebar({
  activeView,
  onSelectView,
  requestCount,
  healthOutcome,
  isCheckingHealth,
  onOpenHealthModal,
  isMobileOpen,
  onCloseMobile,
  onNavigateToScopeDrift,
}: SidebarProps) {
  const handleNavigate = (view: WorkspaceView) => {
    onSelectView(view);
    onCloseMobile();
  };

  const renderStatusIndicator = () => {
    if (isCheckingHealth && !healthOutcome) {
      return (
        <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-300">
          <RefreshCw className="h-3.5 w-3.5 animate-spin text-teal-400 shrink-0" aria-hidden="true" />
          <span>Checking backend</span>
        </span>
      );
    }
    if (healthOutcome?.ok) {
      return (
        <span className="inline-flex items-center gap-2 text-xs font-medium text-teal-300">
          <CheckCircle2 className="h-3.5 w-3.5 text-teal-400 shrink-0" aria-hidden="true" />
          <span>Backend connected</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-2 text-xs font-medium text-red-300">
        <AlertCircle className="h-3.5 w-3.5 text-red-400 shrink-0" aria-hidden="true" />
        <span>Backend disconnected</span>
      </span>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0D1526] text-slate-100">
      {/* Brand header */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 px-5 py-5">
        <div className="min-w-0">
          <p className="font-display text-lg font-bold tracking-tight text-slate-50 truncate">
            BriefReady
          </p>
          <p className="mt-0.5 text-xs font-medium text-teal-400 truncate">
            ClarityGuard 360
          </p>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100 lg:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Workspace navigation" className="flex-1 space-y-1.5 px-3 py-5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 ${
                isActive
                  ? 'border border-teal-500/30 bg-teal-500/12 text-teal-300'
                  : 'border border-transparent text-slate-300 hover:bg-slate-800/60 hover:text-slate-100'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-teal-400' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </span>

              {item.id === 'history' && (
                <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                  {requestCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Sidebar footer */}
      <div className="border-t border-slate-800/80 px-4 py-4 space-y-3">
        <div>
          <p className="text-xs font-medium text-slate-200">Developer workspace</p>
          <p className="mt-0.5 text-xs text-slate-400">
            Naitik Morajkar · Round 2
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            onOpenHealthModal();
            onCloseMobile();
          }}
          className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0A1120] px-3 py-2 text-left transition-colors duration-150 hover:border-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
        >
          {renderStatusIndicator()}
          <span className="font-mono text-[11px] text-slate-400 shrink-0">API</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onNavigateToScopeDrift?.();
            onCloseMobile();
          }}
          className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg border border-slate-700 bg-transparent px-3 py-2 text-left text-xs font-medium text-teal-400 transition-colors hover:border-teal-500 hover:text-teal-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
        >
          <span>Scope Drift Detector</span>
          <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-800/90 lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Workspace navigation">
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full border-r border-slate-800 shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
