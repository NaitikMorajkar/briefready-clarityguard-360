import { Router } from 'express';
import {
  extractErrorResponseSchema,
  extractRequestBodySchema,
  extractRequestParamsSchema,
  extractSuccessResponseSchema,
} from '../../shared/extraction.ts';
import { AIProviderError } from '../services/aiProvider.ts';
import {
  ExtractionError,
  extractProjectBrief,
  type ExtractionServiceInput,
  type ExtractionServiceOutput,
  type ExtractProjectBriefOptions,
} from '../services/extractionService.ts';
import { createRateLimiter } from '../middleware/rateLimiter.ts';

export type ExtractBriefFn = (
  input: ExtractionServiceInput,
  options?: ExtractProjectBriefOptions
) => Promise<ExtractionServiceOutput>;

export interface RequestsRouterDeps {
  extractBrief?: ExtractBriefFn;
}

interface MappedHttpError {
  statusCode: number;
  code: string;
  message: string;
  details?: Array<{
    code: string;
    field?: string;
    itemId?: string;
    message: string;
  }>;
}

function mapRouteError(err: unknown): MappedHttpError {
  if (err instanceof AIProviderError) {
    switch (err.code) {
      case 'RATE_LIMITED':
        return {
          statusCode: 429,
          code: err.code,
          message: err.message,
        };
      case 'TIMEOUT':
        return {
          statusCode: 504,
          code: err.code,
          message: err.message,
        };
      case 'MISSING_API_KEY':
      case 'PROVIDER_UNAVAILABLE':
      case 'INVALID_API_KEY':
        return {
          statusCode: 503,
          code: err.code,
          message:
            err.code === 'INVALID_API_KEY'
              ? 'AI provider credentials are invalid or unauthorized on the server.'
              : err.message,
        };
      case 'MODEL_NOT_FOUND':
        return {
          statusCode: 502,
          code: err.code,
          message: 'The configured AI model could not be found or is currently unavailable.',
        };
      case 'INVALID_RESPONSE':
      case 'PROVIDER_ERROR':
      default:
        return {
          statusCode: 502,
          code: err.code,
          message: 'Upstream AI provider returned an invalid response.',
        };
    }
  }

  if (err instanceof ExtractionError) {
    if (err.code === 'INVALID_INPUT') {
      return {
        statusCode: 400,
        code: err.code,
        message: err.message,
      };
    }

    return {
      statusCode: 502,
      code: err.code,
      message: err.message,
      details: err.details.map((detail) => ({
        code: detail.code,
        field: detail.field,
        itemId: detail.itemId,
        message: detail.message,
      })),
    };
  }

  return {
    statusCode: 500,
    code: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected internal server error occurred while processing the request.',
  };
}

export function createRequestsRouter(deps: RequestsRouterDeps = {}): Router {
  const router = Router();
  const extractBrief = deps.extractBrief ?? extractProjectBrief;

  // Rate limiting for AI extraction endpoint (30 requests per minute per IP)
  const extractionRateLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 30,
  });

  // Guard when caller omits :id entirely (POST /api/requests/extract)
  router.post('/requests/extract', (_req, res) => {
    const payload = extractErrorResponseSchema.parse({
      status: 'error',
      code: 'INVALID_REQUEST_ID',
      message: 'A valid request ID is required in the URL path.',
    });
    res.status(400).json(payload);
  });

  router.post('/requests/:id/extract', extractionRateLimiter, async (req, res) => {
    const paramValidation = extractRequestParamsSchema.safeParse(req.params);

    if (!paramValidation.success) {
      const payload = extractErrorResponseSchema.parse({
        status: 'error',
        code: 'INVALID_REQUEST_ID',
        message: 'A valid request ID is required.',
        details: paramValidation.error.issues.map((issue) => ({
          code: 'INVALID_PARAM',
          field: issue.path.join('.') || 'id',
          message: issue.message,
        })),
      });
      res.status(400).json(payload);
      return;
    }

    const bodyValidation = extractRequestBodySchema.safeParse(req.body);

    if (!bodyValidation.success) {
      const payload = extractErrorResponseSchema.parse({
        status: 'error',
        code: 'INVALID_REQUEST_BODY',
        message: 'Invalid extraction request body.',
        details: bodyValidation.error.issues.map((issue) => ({
          code: 'INVALID_BODY',
          field: issue.path.join('.'),
          message: issue.message,
        })),
      });
      res.status(400).json(payload);
      return;
    }

    const controller = new AbortController();
    const handleResponseClose = () => {
      if (!res.writableEnded) {
        controller.abort(new Error('Client connection closed'));
      }
    };
    res.on('close', handleResponseClose);

    try {
      const result = await extractBrief(
        {
          requestId: paramValidation.data.id,
          projectName: bodyValidation.data.projectName,
          clientName: bodyValidation.data.clientName,
          originalRequest: bodyValidation.data.originalRequest,
          additionalContext: bodyValidation.data.additionalContext,
        },
        { signal: controller.signal }
      );

      if (res.headersSent) {
        return;
      }

      const responsePayload = extractSuccessResponseSchema.parse({
        status: 'ok',
        extraction: result.extraction,
      });

      res.status(200).json(responsePayload);
    } catch (err) {
      if (res.headersSent) {
        return;
      }

      const mapped = mapRouteError(err);
      const errorPayload = extractErrorResponseSchema.parse({
        status: 'error',
        code: mapped.code,
        message: mapped.message,
        ...(mapped.details && mapped.details.length > 0
          ? { details: mapped.details }
          : {}),
      });

      res.status(mapped.statusCode).json(errorPayload);
    } finally {
      res.off('close', handleResponseClose);
    }
  });

  return router;
}

export const requestsRouter = createRequestsRouter();
