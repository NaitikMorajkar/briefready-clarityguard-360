import { useState, useCallback } from 'react';
import { FileText, AlertCircle, ArrowRight, X } from 'lucide-react';
import type { ProjectRequest, StructuredExtractionResult } from '../../types/request';
import type { SignOffRecord } from '../../types/signOff';
import {
  saveLocalVaultProject,
  type SaveProjectInput,
  renameLocalVaultProject,
  type RenameProjectInput,
  deleteLocalVaultProject,
} from '../../lib/localVault';

interface SaveProjectDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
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
  const [projectName, setProjectName] = useState(currentRequest?.projectName ?? '');
  const [clientName, setClientName] = useState(currentRequest?.clientName ?? '');
  const [isLoading, setIsLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSave = useCallback(async () => {
    if (!projectName.trim()) {
      setLocalError('Project name is required.');
      return;
    }

    setIsLoading(true);
    setLocalError(null);

    try {
      const input: SaveProjectInput = {
        projectName: projectName.trim(),
        clientName: clientName.trim(),
        originalRequest: currentRequest?.originalRequest ?? '',
        additionalContext: currentRequest?.additionalContext ?? '',
        status: currentRequest?.status ?? 'Saved — awaiting analysis',
        extraction: extraction ?? null,
        signOffRecord: signOffRecord ?? null,
        approvedScenario: approvedScenario ?? null,
      };

      const result = saveLocalVaultProject(input);

      if (result.ok) {
        onSaved();
        onClose();
      } else {
        setLocalError(result.error);
      }
    } catch {
      setLocalError('Failed to save project. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [
    projectName,
    clientName,
    currentRequest,
    extraction,
    signOffRecord,
    approvedScenario,
    onSaved,
    onClose,
  ]);

  const handleClose = useCallback(() => {
    onClose();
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
              Save to Local Vault
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Save this analyzed project to your browser's local storage.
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

        <div className="space-y-4">
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
            <div className="flex items-start gap-3">
              <FileText className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-slate-200">
                  Stored locally in your browser
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Projects are saved to localStorage on this device only. They are
                  not uploaded to any server and will not sync across browsers or
                  devices.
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
            <button
              type="button"
              onClick={handleSave}
              disabled={isLoading}
              className="w-full min-h-[44px] rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
              <span>{isLoading ? 'Saving...' : 'Save to Local Vault'}</span>
            </button>
          </div>
        </div>

        {localError && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3">
            <p className="text-xs text-red-200 flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
              {localError}
            </p>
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
  onRenamed: () => void;
}

export function RenameProjectDialog({
  open,
  onClose,
  projectId,
  currentName,
  onRenamed,
}: RenameProjectDialogProps) {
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
        const result = renameLocalVaultProject(projectId, {
          projectName: newName.trim(),
        });

        if (result.ok) {
          onRenamed();
          onClose();
        } else {
          setLocalError(result.error);
        }
      } catch {
        setLocalError('Failed to rename project. Please try again.');
      } finally {
        setIsLoading(false);
      }
    },
    [projectId, newName, onRenamed, onClose]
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
          <h3 className="font-display text-lg font-bold text-slate-50">
            Rename Project
          </h3>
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
  onDeleted: () => void;
}

export function DeleteProjectDialog({
  open,
  onClose,
  projectId,
  projectName,
  onDeleted,
}: DeleteProjectDialogProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleDelete = useCallback(async () => {
    setIsLoading(true);
    setLocalError(null);

    try {
      const result = deleteLocalVaultProject(projectId);
      if (result.ok) {
        onDeleted();
        onClose();
      } else {
        setLocalError(result.error);
      }
    } catch {
      setLocalError('Failed to delete project. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [projectId, onDeleted, onClose]);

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
          <h3 className="font-display text-lg font-bold text-slate-50">
            Delete Project
          </h3>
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
            removed from your local vault.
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
