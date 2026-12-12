import { AlertTriangle } from 'lucide-react';
import type { ProjectRequest } from '../types/request';

interface DeleteConfirmModalProps {
  request: ProjectRequest | null;
  onCancel: () => void;
  onConfirm: (requestId: string) => void;
}

export function DeleteConfirmModal({
  request,
  onCancel,
  onConfirm,
}: DeleteConfirmModalProps) {
  if (!request) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-confirm-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs"
        onClick={onCancel}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-800 bg-[#0E1729] p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-500/30 bg-red-500/10 text-red-400">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2
              id="delete-confirm-title"
              className="font-display text-lg font-semibold text-slate-50"
            >
              Delete Project Request
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-slate-100">{request.projectName}</span>{' '}
              <span className="font-mono text-xs text-slate-400">({request.id})</span>?
              This removes the saved intake record from local storage and cannot be undone.
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-700 bg-transparent px-4 py-2 text-xs font-medium text-slate-200 transition-colors duration-150 hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(request.id)}
            className="inline-flex min-h-[40px] items-center rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-red-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
          >
            Confirm Delete
          </button>
        </div>
      </div>
    </div>
  );
}
