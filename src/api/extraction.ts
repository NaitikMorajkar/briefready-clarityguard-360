import {
  extractErrorResponseSchema,
  extractSuccessResponseSchema,
  type ExtractErrorResponse,
  type ProjectRequest,
  type StructuredExtractionResult,
} from '../types/request';
import { apiUrl } from './base';

export interface ExtractRequestSuccess {
  ok: true;
  extraction: StructuredExtractionResult;
}

export interface ExtractRequestFailure {
  ok: false;
  code: string;
  message: string;
  statusCode?: number;
  details?: ExtractErrorResponse['details'];
}

export type ExtractRequestOutcome = ExtractRequestSuccess | ExtractRequestFailure;

export interface ExtractRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

const DEFAULT_CLIENT_TIMEOUT_MS = 35_000;

function formatUserFriendlyError(
  code: string,
  fallbackMessage: string,
  statusCode?: number
): string {
  switch (code) {
    case 'MISSING_API_KEY':
    case 'INVALID_API_KEY':
    case 'PROVIDER_UNAVAILABLE':
      return 'AI extraction service is not configured or is currently unavailable on the server.';
    case 'MODEL_NOT_FOUND':
      return 'The configured AI model was not found or is currently unavailable on the provider.';
    case 'RATE_LIMITED':
      return 'The AI extraction service is temporarily rate-limited. Please wait a moment and try again.';
    case 'TIMEOUT':
      return 'The extraction request timed out before the server responded. Please try again.';
    case 'EVIDENCE_VERIFICATION_FAILED':
      return 'Extracted requirements failed server evidence verification against the original client text. Please retry extraction.';
    case 'INVALID_JSON':
    case 'SCHEMA_VALIDATION_FAILED':
    case 'INVALID_RESPONSE':
    case 'PROVIDER_ERROR':
      return 'The AI provider returned an invalid extraction payload that failed verification. Please try again.';
    case 'INVALID_REQUEST_ID':
    case 'INVALID_REQUEST_BODY':
    case 'INVALID_INPUT':
    case 'MALFORMED_JSON':
      return fallbackMessage || 'The request details could not be validated for extraction.';
    case 'PAYLOAD_TOO_LARGE':
      return 'The request text exceeds the maximum payload size accepted by the server.';
    default:
      if (statusCode && statusCode >= 500) {
        return fallbackMessage || 'The backend encountered an unexpected error during extraction.';
      }
      return fallbackMessage || 'Extraction failed. Please try again.';
  }
}

export async function extractRequest(
  request: ProjectRequest,
  options: ExtractRequestOptions = {}
): Promise<ExtractRequestOutcome> {
  const fetchImpl = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_CLIENT_TIMEOUT_MS;
  const controller = new AbortController();

  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const handleExternalAbort = () => {
    controller.abort();
  };

  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(timeoutId);
      return {
        ok: false,
        code: 'ABORTED',
        message: 'Extraction request was cancelled.',
      };
    }
    options.signal.addEventListener('abort', handleExternalAbort, { once: true });
  }

  try {
    const response = await fetchImpl(
      apiUrl(`/api/requests/${encodeURIComponent(request.id)}/extract`),
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          projectName: request.projectName,
          clientName: request.clientName,
          originalRequest: request.originalRequest,
          additionalContext: request.additionalContext,
        }),
        signal: controller.signal,
      }
    );

    const rawText = await response.text();
    let rawBody: unknown = null;
    let jsonParseFailed = false;
    try {
      rawBody = rawText.trim().length > 0 ? JSON.parse(rawText) : null;
    } catch {
      rawBody = null;
      jsonParseFailed = true;
    }

    if (!response.ok) {
      const parsedError = extractErrorResponseSchema.safeParse(rawBody);
      if (parsedError.success) {
        return {
          ok: false,
          code: parsedError.data.code,
          message: formatUserFriendlyError(
            parsedError.data.code,
            parsedError.data.message,
            response.status
          ),
          statusCode: response.status,
          details: parsedError.data.details,
        };
      }

      const unavailable = response.status === 502 || response.status === 503 || response.status === 504;
      return {
        ok: false,
        code: response.status === 504 ? 'TIMEOUT' : unavailable ? 'BACKEND_UNAVAILABLE' : 'HTTP_ERROR',
        message:
          response.status === 504
            ? 'The backend timed out while processing the extraction request.'
            : unavailable
              ? 'The BriefReady backend service is currently unavailable.'
              : `Extraction request failed with HTTP ${response.status}.`,
        statusCode: response.status,
      };
    }

    if (jsonParseFailed || rawBody === null) {
      const trimmedText = rawText.trim();
      const isHtml =
        trimmedText.startsWith('<!') ||
        trimmedText.startsWith('<html') ||
        (response.headers.get('content-type') ?? '').toLowerCase().includes('text/html');

      return {
        ok: false,
        code: 'INVALID_RESPONSE',
        message: isHtml
          ? 'The extraction endpoint returned HTML instead of JSON. Ensure the BriefReady backend server is handling /api requests.'
          : 'The backend returned a non-JSON response instead of an extraction payload.',
        statusCode: response.status,
      };
    }

    const parsed200Error = extractErrorResponseSchema.safeParse(rawBody);
    if (parsed200Error.success) {
      return {
        ok: false,
        code: parsed200Error.data.code,
        message: formatUserFriendlyError(
          parsed200Error.data.code,
          parsed200Error.data.message,
          response.status
        ),
        statusCode: response.status,
        details: parsed200Error.data.details,
      };
    }

    const parsedSuccess = extractSuccessResponseSchema.safeParse(rawBody);
    if (!parsedSuccess.success) {
      return {
        ok: false,
        code: 'INVALID_RESPONSE',
        message: 'The backend returned an unexpected extraction response format.',
        statusCode: response.status,
      };
    }

    if (parsedSuccess.data.extraction.requestId !== request.id) {
      return {
        ok: false,
        code: 'INVALID_RESPONSE',
        message: 'The returned extraction record ID did not match the selected request.',
        statusCode: response.status,
      };
    }

    return {
      ok: true,
      extraction: parsedSuccess.data.extraction,
    };
  } catch (err) {
    if (timedOut) {
      return {
        ok: false,
        code: 'TIMEOUT',
        message: 'The extraction request timed out before receiving a server response. Please try again.',
      };
    }

    if (options.signal?.aborted) {
      return {
        ok: false,
        code: 'ABORTED',
        message: 'Extraction request was cancelled.',
      };
    }

    const detail = err instanceof Error ? err.message : '';
    const isNetworkFailure =
      err instanceof TypeError ||
      /fetch|network|connect|econnrefused/i.test(detail);

    return {
      ok: false,
      code: isNetworkFailure ? 'NETWORK_ERROR' : 'UNEXPECTED_CLIENT_ERROR',
      message: isNetworkFailure
        ? 'Unable to connect to the BriefReady backend. Check that the server is running and try again.'
        : 'An unexpected error occurred while sending the extraction request.',
    };
  } finally {
    clearTimeout(timeoutId);
    options.signal?.removeEventListener('abort', handleExternalAbort);
  }
}
