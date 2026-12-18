import { AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import { apiUrl } from '../api/base';
import type { HealthCheckOutcome } from '../api/health';

interface HealthStatusCardProps {
  outcome: HealthCheckOutcome | null;
  isChecking: boolean;
  onRefresh: () => void;
}

function formatCheckedTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function HealthStatusCard({
  outcome,
  isChecking,
  onRefresh,
}: HealthStatusCardProps) {
  const isConnected = outcome?.ok === true;
  const isFailed = outcome?.ok === false;

  return (
    <section
      aria-labelledby="backend-status-heading"
      className="rounded-xl border border-slate-800 bg-[#0E1729] p-6"
    >
      <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-800/80">
        <div>
          <p className="text-xs font-medium text-slate-400">
            Backend Verification · GET /api/health
          </p>
          <h2
            id="backend-status-heading"
            className="mt-1 font-display text-lg font-semibold text-slate-50"
          >
            System Connection Status
          </h2>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isChecking}
          aria-label="Re-verify backend connection"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors duration-150 hover:border-teal-500/60 hover:text-teal-300 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isChecking ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{isChecking ? 'Verifying' : 'Re-verify'}</span>
        </button>
      </div>

      {/* Live status summary */}
      <div className="py-5 border-b border-slate-800/80">
        {isChecking && !outcome ? (
          <div className="flex items-center gap-3 text-slate-300">
            <RefreshCw className="h-5 w-5 animate-spin text-teal-400 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-slate-100">Connecting to Express API</p>
              <p className="text-xs text-slate-400">Validating /api/health payload with Zod</p>
            </div>
          </div>
        ) : isConnected ? (
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-teal-400 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-teal-300">
                Connected — Backend Healthy
              </p>
              <p className="text-xs text-slate-400">
                Zod contract verified · HTTP 200 OK
              </p>
            </div>
          </div>
        ) : isFailed ? (
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 text-red-400 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-red-300">
                Disconnected — Health Check Failed
              </p>
              <p className="mt-0.5 text-xs text-slate-300">{outcome.error}</p>
            </div>
          </div>
        ) : null}
      </div>

      {/* Telemetry table */}
      {isChecking && !outcome ? (
        <div className="divide-y divide-slate-800/70 pt-1" aria-hidden="true">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="flex items-center justify-between py-3">
              <div className="h-3.5 w-28 rounded bg-slate-800/80" />
              <div className="h-3.5 w-36 rounded bg-slate-800/80" />
            </div>
          ))}
        </div>
      ) : outcome?.ok ? (
        <dl className="divide-y divide-slate-800/70 text-sm">
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-400">Service</dt>
            <dd className="font-mono text-xs text-slate-100 tabular-nums">
              {outcome.data.service}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-400">Framework</dt>
            <dd className="font-medium text-slate-100">{outcome.data.framework}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-400">Environment</dt>
            <dd className="font-mono text-xs text-slate-200">{outcome.data.environment}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-400">Round-Trip Latency</dt>
            <dd className="font-mono text-xs text-teal-300 tabular-nums">
              {outcome.latencyMs} ms
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-400">Server Uptime</dt>
            <dd className="font-mono text-xs text-slate-200 tabular-nums">
              {outcome.data.uptimeSeconds.toFixed(2)} s
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-400">Last Verified</dt>
            <dd className="font-mono text-xs text-slate-300 tabular-nums">
              {formatCheckedTime(outcome.checkedAt)}
            </dd>
          </div>
        </dl>
      ) : (
        <div className="pt-4 text-xs text-slate-400">
          Target endpoint:{' '}
          <span className="font-mono text-slate-300">
            {outcome?.targetUrl ?? apiUrl('/api/health')}
          </span>
          . Check network connectivity, CORS allowed origins, and{' '}
          <span className="font-mono text-slate-300">VITE_API_BASE_URL</span>{' '}
          configuration, then retry verification.
        </div>
      )}
    </section>
  );
}
