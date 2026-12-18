import { ArrowRight, Clock, FileText, LogOut, User, Zap } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from './AuthProvider';
import {
  vaultListProjects,
  type VaultApiOptions,
} from '../../lib/vault';
import type { WorkspaceView } from '../../types/request';

interface AuthenticatedDashboardProps {
  onSignOut: () => void;
  onNavigate: (view: WorkspaceView) => void;
  user: { id: string; email: string } | null;
}

export function AuthenticatedDashboard({
  onSignOut,
  onNavigate,
  user,
}: AuthenticatedDashboardProps) {
  const { state, refreshSession } = useAuth();
  const accessToken = state.status === 'authenticated' ? state.session.accessToken : null;

  const [projects, setProjects] = useState<Array<{
    id: string;
    projectName: string;
    clientName: string;
    createdAt: string;
    updatedAt: string;
    status: string;
  }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const vaultOptions: VaultApiOptions = {
    accessToken,
    fetchFn: fetch,
  };

  const loadProjects = useCallback(async () => {
    if (!accessToken) {
      setProjects([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const result = await vaultListProjects(vaultOptions);
      if (result.ok) {
        setProjects(result.projects);
      } else {
        setError(result.error.message);
        if (result.error.code === 'SESSION_EXPIRED') {
          await refreshSession();
        }
      }
    } catch {
      setError('Failed to load projects.');
    } finally {
      setIsLoading(false);
    }
  }, [accessToken, refreshSession]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const formatDate = (isoString: string): string =>
    new Date(isoString).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6 sm:p-8">
        <div className="flex items-center justify-between gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-50 sm:text-xl">
              Welcome back, {user?.email?.split('@')[0] ?? 'there'}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Your Project Vault is ready. Save, reopen, and manage your project briefs.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <User className="h-8 w-8 rounded-full bg-slate-800 text-teal-400" aria-hidden="true" />
          </div>
        </div>
      </section>

      {/* Error state */}
      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-4">
          <p className="text-xs text-red-200">{error}</p>
        </div>
      )}

      {/* Quick stats */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#0E1729] p-5">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
            Saved Projects
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-50 tabular-nums">
            {projects.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0E1729] p-5">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
            Recent Activity
          </p>
          <p className="mt-1 text-2xl font-bold text-teal-400 tabular-nums">
            {projects.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0E1729] p-5">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
            Account Status
          </p>
          <p className="mt-1 text-xs font-medium text-teal-300">
            Active · {user?.email}
          </p>
        </div>
      </section>

      {/* Recent Projects */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6">
        <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-4 mb-5">
          <h3 className="font-medium text-slate-100">Recent Projects</h3>
          <button
            type="button"
            onClick={() => onNavigate('vault')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-transparent px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-teal-400 hover:border-teal-500 hover:text-teal-300 transition-colors"
          >
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
            <span>View All in Vault</span>
          </button>
        </div>

        {isLoading ? (
          <div className="h-40 flex items-center justify-center">
            <p className="text-xs text-slate-400 italic">Loading projects…</p>
          </div>
        ) : projects.length === 0 ? (
          <div className="h-48 flex flex-col items-center justify-center text-center">
            <FileText className="h-10 w-10 text-slate-600 mb-3" aria-hidden="true" />
            <p className="text-sm text-slate-300 mb-2">No saved projects yet</p>
            <p className="text-xs text-slate-500 max-w-xs">
              Save your analyzed projects to your vault so you can access them from any device.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {projects.slice(0, 5).map((project) => (
              <div
                key={project.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#080E1A] p-3 hover:border-slate-600 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="h-4 w-4 text-teal-400 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100 truncate">
                      {project.projectName}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">
                      {project.clientName || 'No client'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-slate-400 shrink-0">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  <span>{formatDate(project.updatedAt)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Actions */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('vault')}
          className="min-h-[48px] rounded-xl bg-teal-500 px-5 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
        >
          <FileText className="h-4 w-4 mr-2" aria-hidden="true" />
          <span>Open Project Vault</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('account-settings')}
          className="min-h-[48px] rounded-xl border border-slate-700 bg-transparent px-5 py-3 text-sm font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
        >
          <User className="h-4 w-4 mr-2" aria-hidden="true" />
          <span>Account Settings</span>
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="min-h-[48px] rounded-xl border border-slate-700 bg-transparent px-5 py-3 text-sm font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
        >
          <LogOut className="h-4 w-4 mr-2" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </section>
    </div>
  );
}
