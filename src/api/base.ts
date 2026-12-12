/**
 * Production API base URL for the BriefReady backend.
 *
 * Configured via VITE_API_BASE_URL so the same frontend build can call
 * different backends per environment without rebuilding:
 *   - Local development: unset (or http://localhost:3000) -> relative /api paths
 *     hit the co-located Express server.
 *   - Production: set VITE_API_BASE_URL to your Render backend URL
 *
 * Only variables prefixed with VITE_ are exposed to Vite client code.
 * The direct member-access form below is intentionally used so Vite inlines
 * VITE_API_BASE_URL at build time; the try/catch keeps plain Node test
 * runners (no import.meta.env) from crashing.
 */

let rawBaseUrl: string | undefined;
try {
  rawBaseUrl = import.meta.env.VITE_API_BASE_URL;
} catch {
  rawBaseUrl = undefined;
}

export const API_BASE_URL = rawBaseUrl ? rawBaseUrl.replace(/\/$/, '') : '';

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}
