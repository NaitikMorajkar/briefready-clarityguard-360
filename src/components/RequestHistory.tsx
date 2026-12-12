import { Fragment, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FilePlus2,
  Loader2,
  RotateCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ExtractRequestFailure } from '../api/extraction';
import { computeExtractionSummary } from '../lib/extractionWorkflow';
import {
  REQUEST_STATUS,
  type ProjectRequest,
  type WorkspaceView,
} from '../types/request';

interface RequestHistoryProps {
  requests: ProjectRequest[];
  extractingIds: string[];
  extractionErrors: Record<string, ExtractRequestFailure>;
  onExtractRequest: (request: ProjectRequest) => void;
  onOpenExtraction: (request: ProjectRequest) => void;
  onDismissExtractionError: (requestId: string) => void;
  onOpenRequest: (request: ProjectRequest) => void;
  onRequestDelete: (request: ProjectRequest) => void;
  onNavigate: (view: WorkspaceView) => void;
}

function formatCreatedDate(isoString: string): string {
  return new Date(isoString).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function RequestHistory({
  requests,
  extractingIds,
  extractionErrors,
  onExtractRequest,
  onOpenExtraction,
  onDismissExtractionError,
  onOpenRequest,
  onRequestDelete,
  onNavigate,
}: RequestHistoryProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredRequests = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return requests;
    }

    return requests.filter((req) => {
      return (
        req.projectName.toLowerCase().includes(query) ||
        req.clientName.toLowerCase().includes(query) ||
        req.id.toLowerCase().includes(query)
      );
    });
  }, [requests, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-[#0E1729] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-50">
            Saved Project Requests
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            <span className="font-mono tabular-nums text-slate-200">{requests.length}</span>{' '}
            {requests.length === 1 ? 'record' : 'records'} stored locally in your browser
          </p>
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by project, client, or ID"
            aria-label="Search saved requests"
            className="block w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#080E1A] pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-teal-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Empty States or Data View */}
      {requests.length === 0 ? (
        <section className="rounded-xl border border-slate-800 bg-[#0E1729] px-6 py-14 text-center">
          <h3 className="font-display text-base font-semibold text-slate-100">
            No saved requests found
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Create your first project request to preserve the client&apos;s original brief
            and run ClarityGuard 360 requirements extraction.
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={() => onNavigate('new-request')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-teal-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors duration-150 hover:bg-teal-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
            >
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              <span>+ Create New Request</span>
            </button>
          </div>
        </section>
      ) : filteredRequests.length === 0 ? (
        <section className="rounded-xl border border-slate-800 bg-[#0E1729] px-6 py-12 text-center">
          <h3 className="font-display text-base font-semibold text-slate-100">
            No matching requests
          </h3>
          <p className="mt-1.5 text-sm text-slate-400">
            No saved requests matched &ldquo;{searchQuery.trim()}&rdquo;.
          </p>
          <div className="mt-5">
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
            >
              Clear Search
            </button>
          </div>
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#0E1729]">
          {/* Desktop Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0A1120] text-xs font-medium text-slate-400">
                  <th scope="col" className="px-6 py-3.5">
                    Project Name
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Client Name
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Created Date
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Extraction Status
                  </th>
                  <th scope="col" className="px-6 py-3.5 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredRequests.map((req) => {
                  const isExtracting = extractingIds.includes(req.id);
                  const error = extractionErrors[req.id];
                  const hasExtraction = Boolean(req.extraction);
                  const summary = req.extraction
                    ? computeExtractionSummary(req.extraction)
                    : null;

                  return (
                    <Fragment key={req.id}>
                      <tr className="transition-colors duration-150 hover:bg-slate-800/25">
                        <td className="px-6 py-4">
                          <p className="font-medium text-slate-100">{req.projectName}</p>
                          <p className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
                            {req.id}
                          </p>
                        </td>
                        <td className="px-4 py-4 text-slate-300">
                          {req.clientName || 'Not specified'}
                        </td>
                        <td className="px-4 py-4 font-mono text-xs text-slate-300 tabular-nums whitespace-nowrap">
                          {formatCreatedDate(req.createdAt)}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          {isExtracting ? (
                            <div className="flex items-center gap-1.5 text-xs font-medium text-teal-300">
                              <Loader2
                                className="h-3.5 w-3.5 animate-spin shrink-0"
                                aria-hidden="true"
                              />
                              <span>Extracting requirements...</span>
                            </div>
                          ) : hasExtraction && summary ? (
                            <div>
                              <div className="flex items-center gap-1.5 text-xs font-medium text-teal-300">
                                <CheckCircle2
                                  className="h-3.5 w-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>{REQUEST_STATUS.EXTRACTED}</span>
                              </div>
                              <p className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
                                {summary.confirmedCount} confirmed · {summary.inferredCount}{' '}
                                inferred
                              </p>
                            </div>
                          ) : (
                            <span className="text-xs font-medium text-slate-300">
                              {req.status}
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-2">
                            {hasExtraction ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onOpenExtraction(req)}
                                  disabled={isExtracting}
                                  aria-label={`View extraction for ${req.projectName}`}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors duration-150 hover:bg-teal-400 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
                                >
                                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>View Extraction</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onExtractRequest(req)}
                                  disabled={isExtracting}
                                  aria-label={`Re-extract requirements for ${req.projectName}`}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-teal-500/40 bg-teal-500/10 px-3 py-1.5 text-xs font-medium text-teal-200 transition-colors duration-150 hover:border-teal-400 hover:bg-teal-500/20 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
                                >
                                  {isExtracting ? (
                                    <Loader2
                                      className="h-3.5 w-3.5 animate-spin"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                  <span>{isExtracting ? 'Extracting...' : 'Re-extract'}</span>
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onExtractRequest(req)}
                                disabled={isExtracting}
                                aria-label={`Extract requirements for ${req.projectName}`}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors duration-150 hover:bg-teal-400 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
                              >
                                {isExtracting ? (
                                  <Loader2
                                    className="h-3.5 w-3.5 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>
                                  {isExtracting ? 'Extracting...' : 'Extract Requirements'}
                                </span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onOpenRequest(req)}
                              aria-label={`Open request ${req.projectName}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors duration-150 hover:border-teal-500/60 hover:text-teal-300 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Open Request</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestDelete(req)}
                              disabled={isExtracting}
                              aria-label={`Delete ${req.projectName}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors duration-150 hover:border-red-500/50 hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>

                      {error && (
                        <tr className="bg-red-950/20">
                          <td colSpan={5} className="px-6 py-3">
                            <div
                              role="alert"
                              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-200"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                <AlertCircle
                                  className="mt-0.5 h-4 w-4 text-red-400 shrink-0"
                                  aria-hidden="true"
                                />
                                <div className="min-w-0">
                                  <p className="font-medium text-red-200">
                                    Extraction failed for {req.projectName}
                                  </p>
                                  <p className="mt-0.5 text-red-300/90">{error.message}</p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onExtractRequest(req)}
                                  disabled={isExtracting}
                                  className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-red-400/40 bg-red-500/15 px-3 py-1 text-xs font-medium text-red-100 hover:bg-red-500/25 disabled:opacity-50 whitespace-nowrap"
                                >
                                  Retry
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDismissExtractionError(req.id)}
                                  aria-label={`Dismiss extraction error for ${req.projectName}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-red-300 hover:bg-red-500/20 hover:text-white"
                                >
                                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Tablet & Mobile Card List */}
          <ul className="divide-y divide-slate-800/80 lg:hidden">
            {filteredRequests.map((req) => {
              const isExtracting = extractingIds.includes(req.id);
              const error = extractionErrors[req.id];
              const hasExtraction = Boolean(req.extraction);
              const summary = req.extraction
                ? computeExtractionSummary(req.extraction)
                : null;

              return (
                <li key={req.id} className="p-5 space-y-3">
                  <div>
                    <p className="font-mono text-xs text-slate-400 tabular-nums">{req.id}</p>
                    <p className="mt-0.5 font-display text-base font-semibold text-slate-100 break-words">
                      {req.projectName}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
                    <span>{req.clientName || 'Client not specified'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatCreatedDate(req.createdAt)}
                    </span>
                  </div>

                  <div>
                    {isExtracting ? (
                      <div className="flex items-center gap-1.5 text-xs font-medium text-teal-300">
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin shrink-0"
                          aria-hidden="true"
                        />
                        <span>Extracting requirements...</span>
                      </div>
                    ) : hasExtraction && summary ? (
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-teal-300">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{REQUEST_STATUS.EXTRACTED}</span>
                        </span>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span className="font-mono text-slate-400 tabular-nums">
                          {summary.confirmedCount} confirmed · {summary.inferredCount}{' '}
                          inferred
                        </span>
                      </div>
                    ) : (
                      <p className="text-xs font-medium text-slate-300">{req.status}</p>
                    )}
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-200"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <AlertCircle
                            className="mt-0.5 h-4 w-4 text-red-400 shrink-0"
                            aria-hidden="true"
                          />
                          <p className="text-red-200">{error.message}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDismissExtractionError(req.id)}
                          aria-label={`Dismiss extraction error for ${req.projectName}`}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-red-300 hover:bg-red-500/20"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {hasExtraction ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenExtraction(req)}
                          disabled={isExtracting}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
                        >
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>View Extraction</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onExtractRequest(req)}
                          disabled={isExtracting}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-teal-500/40 bg-teal-500/10 px-3.5 py-2 text-xs font-medium text-teal-200 transition-colors hover:border-teal-400 hover:bg-teal-500/20 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
                        >
                          {isExtracting ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{isExtracting ? 'Extracting...' : 'Re-extract'}</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onExtractRequest(req)}
                        disabled={isExtracting}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
                      >
                        {isExtracting ? (
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {isExtracting ? 'Extracting...' : 'Extract Requirements'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenRequest(req)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-teal-500/60 hover:text-teal-300 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Open Request</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDelete(req)}
                      disabled={isExtracting}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-red-500/25 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300 transition-colors hover:border-red-500/50 hover:bg-red-500/20 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
