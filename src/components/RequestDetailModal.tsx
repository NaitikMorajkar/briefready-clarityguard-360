import { Trash2, X } from 'lucide-react';
import type { ProjectRequest } from '../types/request';

interface RequestDetailModalProps {
  request: ProjectRequest | null;
  onClose: () => void;
  onRequestDelete: (request: ProjectRequest) => void;
}

function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function RequestDetailModal({
  request,
  onClose,
  onRequestDelete,
}: RequestDetailModalProps) {
  if (!request) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="request-detail-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E1729] shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-5">
          <div className="min-w-0">
            <p className="font-mono text-xs text-teal-400 tabular-nums">
              {request.id} · {request.status}
            </p>
            <h2
              id="request-detail-title"
              className="mt-1 font-display text-xl font-semibold text-slate-50 break-words"
            >
              {request.projectName}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close request details"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#0A1120] text-slate-300 hover:border-slate-700 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <dl className="grid grid-cols-1 gap-4 border-b border-slate-800/80 pb-5 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-400">Client Name</dt>
              <dd className="mt-1 text-sm font-medium text-slate-100">
                {request.clientName || 'Not specified'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Created Date</dt>
              <dd className="mt-1 font-mono text-xs text-slate-200 tabular-nums">
                {formatDateTime(request.createdAt)}
              </dd>
            </div>
          </dl>

          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold tracking-wide text-slate-300">
                Original Client Request (Verbatim)
              </h3>
              <span className="text-xs text-slate-400">Unmodified intake text</span>
            </div>
            <div className="mt-2.5 rounded-lg border border-slate-800 bg-[#080E1A] p-4 text-sm leading-relaxed text-slate-100 whitespace-pre-wrap break-words">
              {request.originalRequest}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-wide text-slate-300">
              Additional Context
            </h3>
            <div className="mt-2.5 rounded-lg border border-slate-800 bg-[#080E1A] p-4 text-sm leading-relaxed text-slate-300 whitespace-pre-wrap break-words">
              {request.additionalContext || 'No additional context provided.'}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-[#0A1120] px-6 py-4">
          <button
            type="button"
            onClick={() => onRequestDelete(request)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-300 transition-colors duration-150 hover:border-red-500/50 hover:bg-red-500/20 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Delete Request</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 transition-colors duration-150 hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
