import { useState, useCallback } from 'react';
import { FileText, AlertCircle, ArrowRight, X } from 'lucide-react';
import type { ProjectRequest, StructuredExtractionResult } from '../../types/request';
import type { SignOffRecord } from '../../types/signOff';
import { useAuth } from '../auth/AuthProvider';
import { vaultSaveProject, type VaultApiOptions } from '../../lib/vault';

interface SaveProjectDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved: (projectId: string) => void;
  currentRequest: ProjectRequest | null;
  extraction: StructuredExtractionResult | null;
  signOffRecord: SignOffRecord | null;
  approvedScenario: unknown | null;
}

export function SaveProjectDialog({
  open,
  onClose,
  onSaved,
  currentRequest,
  extraction,
  signOffRecord,
  approvedScenario,
}: SaveProjectDialogProps) {
  const { state, signUp, signIn } = useAuth();
  const accessToken = state.status === 'authenticated' ? state.session.accessToken : null;

  const [projectName, setProjectName] = useState(currentRequest?.projectName ?? '');
  const [clientName, setClientName] = useState(currentRequest?.clientName ?? '');
  const [isLoading, setIsLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [showAuth, setShowAuth] = useState(false);

  const vaultOptions: VaultApiOptions = {
    accessToken,
    fetchFn: fetch,
  };

  const handleSave = useCallback(async () => {
    if (!accessToken) {
      setShowAuth(true);
      setLocalError(null);
      return;
    }

    if (!projectName.trim()) {
      setLocalError('Project name is required.');
      return;
    }

    setIsLoading(true);
    setLocalError(null);

    try {
      const result = await vaultSaveProject(
        {
          projectName: projectName.trim(),
          clientName: clientName.trim(),
          originalRequest: currentRequest?.originalRequest ?? '',
          additionalContext: currentRequest?.additionalContext ?? '',
          status: currentRequest?.status ?? 'Saved — awaiting analysis',
          extraction: extraction ?? null,
          signOffRecord: signOffRecord ?? null,
          approvedScenario: approvedScenario ?? null,
        },
        vaultOptions
      );

      if (result.ok) {
        onSaved(result.project.id);
        onClose();
      } else {
        setLocalError(result.error.message ?? 'Failed to save project.');
        if (result.error.code === 'SESSION_EXPIRED') {
          // Session expired, show auth prompt
          setShowAuth(true);
        }
      }
    } catch {
      setLocalError('Failed to save project. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [
    accessToken,
    projectName,
    clientName,
    currentRequest,
    extraction,
    signOffRecord,
    approvedScenario,
    vaultOptions,
    onSaved,
    onClose,
  ]);

  const handleClose = useCallback(() => {
    onClose();
    setShowAuth(false);
    setLocalError(null);
  }, [onClose]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
        onClick={handleClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-800 bg-[#0E1729] p-6 shadow-2xl">
        <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-4 mb-6">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-50">
              Save to Project Vault
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Save this analyzed project to your account.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {!accessToken && !showAuth && (
          <div className="space-y-4">
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
              <div className="flex items-start gap-3">
                <FileText className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium text-slate-200">
                    Sign in to save your project
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Projects are stored privately in your account and can be
                    accessed from any device.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <label htmlFor="vault-project-name" className="block text-xs font-medium text-slate-400">
                Project name
              </label>
              <input
                id="vault-project-name"
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="My Project Brief"
                className="w-full rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none"
              />
              {clientName && (
                <>
                  <label htmlFor="vault-client-name" className="block text-xs font-medium text-slate-400 mt-2">
                    Client name (optional)
                  </label>
                  <input
                    id="vault-client-name"
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Acme Corporation"
                    className="w-full rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none"
                  />
                </>
              )}
            </div>

            <div className="pt-4">
              <p className="text-xs text-slate-400 mb-3">
                You'll need to sign in or create an account to save this project.
              </p>
              <button
                type="button"
                onClick={() => setShowAuth(true)}
                className="w-full min-h-[44px] rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
              >
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
                <span>Sign in or create account</span>
              </button>
            </div>
          </div>
        )}

        {showAuth && (
          <div className="space-y-4">
            <div className="rounded-lg border border-teal-500/40 bg-teal-500/10 p-4">
              <p className="text-sm font-medium text-slate-200">
                Sign in or create an account to save
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                Your project will be saved to your private vault after signing in.
              </p>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  if (state.status === 'unauthenticated') {
                    // Trigger sign up flow via callback - parent handles this
                  }
                }}
                className="w-full min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-transparent px-3 py-2 text-xs font-medium text-teal-400 hover:border-teal-500 hover:text-teal-300"
              >
                <span>Create new account</span>
              </button>
              <button
                type="button"
                onClick={() => {}}
                className="w-full min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-transparent px-3 py-2 text-xs font-medium text-teal-400 hover:border-teal-500 hover:text-teal-300"
              >
                <span>Sign in to existing account</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="w-full min-h-[36px] rounded-lg border border-slate-700 bg-transparent px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 hover:border-slate-600"
            >
              <span>Cancel</span>
            </button>
          </div>
        )}

        {localError && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3">
            <p className="text-xs text-red-200 flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
              {localError}
            </p>
          </div>
        )}

        {isLoading && (
          <div className="pt-4">
            <button
              type="button"
              disabled
              className="w-full min-h-[44px] rounded-lg bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 cursor-not-allowed"
            >
              <ArrowRight className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Saving...</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

interface RenameProjectDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  currentName: string;
  onRenamed: (projectId: string, newName: string) => void;
}

export function RenameProjectDialog({
  open,
  onClose,
  projectId,
  currentName,
  onRenamed,
}: RenameProjectDialogProps) {
  const { state } = useAuth();
  const accessToken = state.status === 'authenticated' ? state.session.accessToken : null;

  const [newName, setNewName] = useState(currentName);
  const [isLoading, setIsLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setLocalError(null);

      if (!newName.trim()) {
        setLocalError('Project name is required.');
        return;
      }

      setIsLoading(true);
      try {
        // Use fetch directly for rename since vaultRenameProject expects specific shape
        const response = await fetch(
          `/api/vault/projects/${encodeURIComponent(projectId)}/rename`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
            },
            body: JSON.stringify({ projectName: newName.trim() }),
          }
        );

        const rawBody = await response.text();
        let parsed: unknown = null;
        try {
          parsed = rawBody.trim().length > 0 ? JSON.parse(rawBody) : null;
        } catch {
          parsed = null;
        }

        if (!response.ok) {
          setLocalError('Failed to rename project.');
          return;
        }

        if (parsed && typeof parsed === 'object' && 'status' in parsed && parsed.status === 'ok') {
          onRenamed(projectId, newName.trim());
          onClose();
        } else {
          setLocalError('Failed to rename project.');
        }
      } catch {
        setLocalError('Failed to rename project. Please try again.');
      } finally {
        setIsLoading(false);
      }
    },
    [projectId, newName, accessToken, onRenamed, onClose]
  );

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-800 bg-[#0E1729] p-6 shadow-2xl">
        <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-4 mb-6">
          <h3 className="font-display text-lg font-bold text-slate-50">Rename Project</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="rename-project-name" className="block text-xs font-medium text-slate-400">
              New project name
            </label>
            <input
              id="rename-project-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              defaultValue={currentName}
              className="w-full rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none"
            />
          </div>

          {localError && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3">
              <p className="text-xs text-red-200 flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {localError}
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] rounded-lg border border-slate-700 bg-transparent px-4 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 hover:border-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="min-h-[36px] rounded-lg bg-teal-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-60"
            >
              {isLoading ? 'Renaming...' : 'Rename'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface DeleteProjectDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectName: string;
  onDeleted: (projectId: string) => void;
}

export function DeleteProjectDialog({
  open,
  onClose,
  projectId,
  projectName,
  onDeleted,
}: DeleteProjectDialogProps) {
  const { state } = useAuth();
  const accessToken = state.status === 'authenticated' ? state.session.accessToken : null;

  const [isLoading, setIsLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleDelete = useCallback(async () => {
    setIsLoading(true);
    setLocalError(null);

    try {
      const response = await fetch(
        `/api/vault/projects/${encodeURIComponent(projectId)}`,
        {
          method: 'DELETE',
          headers: {
            Accept: 'application/json',
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
        }
      );

      const rawBody = await response.text();
      let parsed: unknown = null;
      try {
        parsed = rawBody.trim().length > 0 ? JSON.parse(rawBody) : null;
      } catch {
        parsed = null;
      }

      if (!response.ok) {
        setLocalError('Failed to delete project.');
        return;
      }

      if (parsed && typeof parsed === 'object' && 'status' in parsed && parsed.status === 'ok') {
        onDeleted(projectId);
        onClose();
      } else {
        setLocalError('Failed to delete project.');
      }
    } catch {
      setLocalError('Failed to delete project. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [projectId, accessToken, onDeleted, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-800 bg-[#0E1729] p-6 shadow-2xl">
        <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-4 mb-6">
          <h3 className="font-display text-lg font-bold text-slate-50">Delete Project</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4">
          <p className="text-sm text-slate-200">
            Are you sure you want to delete <strong>"{projectName}"</strong>?
          </p>
          <p className="text-xs text-slate-400">
            This action cannot be undone. All project data will be permanently
            removed from your vault.
          </p>

          {localError && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3">
              <p className="text-xs text-red-200 flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {localError}
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] rounded-lg border border-slate-700 bg-transparent px-4 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 hover:border-slate-600"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={isLoading}
              className="min-h-[36px] rounded-lg bg-red-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-red-400 disabled:opacity-60"
            >
              {isLoading ? 'Deleting...' : 'Delete Project'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
