import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';
import {
  extractErrorResponseSchema,
  extractSuccessResponseSchema,
  type StructuredExtractionResult,
} from '../../shared/extraction.ts';
import { healthResponseSchema } from '../../shared/health.ts';
import { createApp } from '../app.ts';
import { AIProviderError, GeminiProvider } from '../services/aiProvider.ts';
import {
  ExtractionError,
  extractProjectBrief,
  type ExtractionServiceInput,
} from '../services/extractionService.ts';
import type { ExtractBriefFn } from './requests.ts';

async function withTestServer(
  extractBrief: ExtractBriefFn | undefined,
  run: (baseUrl: string) => Promise<void>
): Promise<void> {
  const app = createApp(
    extractBrief ? { requestsDeps: { extractBrief } } : undefined
  );
  const server = app.listen(0, '127.0.0.1');

  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    await run(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

function createSampleExtraction(requestId: string): StructuredExtractionResult {
  return {
    requestId,
    extractedAt: '2026-12-11T10:30:00.000Z',
    provider: 'gemini',
    model: 'gemini-4-hydrogen',
    functionalRequirements: [
      {
        id: 'FR-01',
        category: 'functional_requirement',
        description: 'Support monthly invoices and customer login.',
        sourceQuote: 'We need a billing portal with monthly invoices and customer login.',
        sourceType: 'original_request',
        epistemicStatus: 'explicit',
        confidence: 'high',
      },
    ],
    nonFunctionalRequirements: [],
    deliverables: [
      {
        id: 'DEL-01',
        category: 'deliverable',
        description: 'Billing portal.',
        sourceQuote: 'billing portal',
        sourceType: 'original_request',
        epistemicStatus: 'explicit',
        confidence: 'high',
      },
    ],
    constraints: [
      {
        id: 'CON-01',
        category: 'constraint',
        description: 'Must support existing customers in v1.',
        sourceQuote: 'The first version should support our existing customers.',
        sourceType: 'additional_context',
        epistemicStatus: 'explicit',
        confidence: 'high',
      },
    ],
    ambiguousStatements: [],
    missingInformation: [],
    sourceReferences: [
      {
        id: 'SRC-01',
        quote: 'We need a billing portal with monthly invoices and customer login.',
        sourceType: 'original_request',
        itemIds: ['FR-01'],
      },
    ],
  };
}

describe('Milestone 3.3 — Extraction API Route (Mocked)', () => {
  it('1. returns 200 and validated extraction for a valid POST /api/requests/:id/extract', async () => {
    let receivedInput: ExtractionServiceInput | undefined;

    const mockExtract: ExtractBriefFn = async (input) => {
      receivedInput = input;
      const extraction = createSampleExtraction(input.requestId);
      return {
        extraction,
        confirmedRequirements: extraction.functionalRequirements,
        inferredSuggestions: [],
        preservedOriginalRequest: input.originalRequest,
      };
    };

    const rawOriginal =
      '  We need a billing portal with monthly invoices and customer login.  ';
    const rawContext = 'The first version should support our existing customers.';

    await withTestServer(mockExtract, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/requests/BR-88442211/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'Enterprise Billing Portal',
          clientName: 'Acme Corp',
          originalRequest: rawOriginal,
          additionalContext: rawContext,
        }),
      });

      assert.equal(response.status, 200);
      const body = await response.json();
      const parsed = extractSuccessResponseSchema.safeParse(body);
      assert.equal(parsed.success, true);
      assert.equal(body.extraction.requestId, 'BR-88442211');

      // Ensure originalRequest and additionalContext were forwarded separately and verbatim
      assert.equal(receivedInput?.originalRequest, rawOriginal);
      assert.equal(receivedInput?.additionalContext, rawContext);
    });
  });

  it('2. returns 400 when request ID is missing or blank whitespace', async () => {
    const mockExtract: ExtractBriefFn = async () => {
      throw new Error('Should not be called');
    };

    await withTestServer(mockExtract, async (baseUrl) => {
      const missingIdRes = await fetch(`${baseUrl}/api/requests/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'Billing Portal',
          originalRequest: 'Need billing.',
        }),
      });
      assert.equal(missingIdRes.status, 400);
      const missingBody = await missingIdRes.json();
      assert.equal(extractErrorResponseSchema.safeParse(missingBody).success, true);

      const blankIdRes = await fetch(`${baseUrl}/api/requests/%20%20/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'Billing Portal',
          originalRequest: 'Need billing.',
        }),
      });
      assert.equal(blankIdRes.status, 400);
    });
  });

  it('3. returns 400 for invalid request body or malformed JSON', async () => {
    const mockExtract: ExtractBriefFn = async () => {
      throw new Error('Should not be called');
    };

    await withTestServer(mockExtract, async (baseUrl) => {
      const missingProjectRes = await fetch(`${baseUrl}/api/requests/BR-1/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalRequest: 'Some request text',
        }),
      });
      assert.equal(missingProjectRes.status, 400);
      const missingProjectBody = await missingProjectRes.json();
      assert.equal(missingProjectBody.code, 'INVALID_REQUEST_BODY');

      const malformedJsonRes = await fetch(`${baseUrl}/api/requests/BR-1/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{ invalid json',
      });
      assert.equal(malformedJsonRes.status, 400);
      const malformedBody = await malformedJsonRes.json();
      assert.equal(malformedBody.code, 'MALFORMED_JSON');
    });
  });

  it('4. returns 400 when originalRequest is empty or whitespace-only', async () => {
    const mockExtract: ExtractBriefFn = async () => {
      throw new Error('Should not be called');
    };

    await withTestServer(mockExtract, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/requests/BR-1/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'Enterprise Billing Portal',
          originalRequest: '   \n\t  ',
        }),
      });

      assert.equal(response.status, 400);
      const body = await response.json();
      assert.equal(body.status, 'error');
      assert.equal(body.code, 'INVALID_REQUEST_BODY');
    });
  });

  it('5. returns 503 when Gemini API key is missing', async () => {
    const mockExtract: ExtractBriefFn = async () => {
      throw new AIProviderError({
        code: 'MISSING_API_KEY',
        message: 'Server GEMINI_API_KEY is not configured.',
        statusCode: 503,
        provider: 'gemini',
      });
    };

    await withTestServer(mockExtract, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/requests/BR-1/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'Enterprise Billing Portal',
          originalRequest: 'Build a billing portal.',
        }),
      });

      assert.equal(response.status, 503);
      const body = await response.json();
      assert.equal(body.code, 'MISSING_API_KEY');
    });
  });

  it('6. returns 429 when Gemini rate limit is exceeded', async () => {
    const mockExtract: ExtractBriefFn = async () => {
      throw new AIProviderError({
        code: 'RATE_LIMITED',
        message: 'Gemini API rate limit or quota exceeded. Please retry shortly.',
        statusCode: 429,
        provider: 'gemini',
        retryable: true,
      });
    };

    await withTestServer(mockExtract, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/requests/BR-1/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'Enterprise Billing Portal',
          originalRequest: 'Build a billing portal.',
        }),
      });

      assert.equal(response.status, 429);
      const body = await response.json();
      assert.equal(body.code, 'RATE_LIMITED');
    });
  });

  it('7. returns 504 on provider request timeout', async () => {
    const mockExtract: ExtractBriefFn = async () => {
      throw new AIProviderError({
        code: 'TIMEOUT',
        message: 'Gemini request timed out before returning a response.',
        statusCode: 504,
        provider: 'gemini',
        retryable: true,
      });
    };

    await withTestServer(mockExtract, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/requests/BR-1/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'Enterprise Billing Portal',
          originalRequest: 'Build a billing portal.',
        }),
      });

      assert.equal(response.status, 504);
      const body = await response.json();
      assert.equal(body.code, 'TIMEOUT');
    });
  });

  it('8. returns 502 on invalid extraction response (malformed JSON or schema error)', async () => {
    const mockExtract: ExtractBriefFn = async () => {
      throw new ExtractionError({
        code: 'INVALID_JSON',
        message: 'AI provider returned malformed JSON that could not be parsed.',
        statusCode: 422,
      });
    };

    await withTestServer(mockExtract, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/requests/BR-1/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'Enterprise Billing Portal',
          originalRequest: 'Build a billing portal.',
        }),
      });

      assert.equal(response.status, 502);
      const body = await response.json();
      assert.equal(body.code, 'INVALID_JSON');
    });
  });

  it('9. returns 502 when evidence verification rejects fabricated quotations (cannot be bypassed)', async () => {
    const realServiceWithMockedGemini: ExtractBriefFn = (input, options) =>
      extractProjectBrief(input, {
        ...options,
        provider: new GeminiProvider({
          apiKey: 'mock-key',
          clientFactory: () => ({
            models: {
              generateContent: async () => ({
                text: JSON.stringify({
                  functionalRequirements: [
                    {
                      id: 'FR-FAKE',
                      category: 'functional_requirement',
                      description: 'Support crypto payments.',
                      sourceQuote: 'We require cryptocurrency checkout.',
                      sourceType: 'original_request',
                      epistemicStatus: 'explicit',
                      confidence: 'high',
                    },
                  ],
                  nonFunctionalRequirements: [],
                  deliverables: [],
                  constraints: [],
                  ambiguousStatements: [],
                  missingInformation: [],
                  sourceReferences: [],
                }),
              }),
            },
          }),
        }),
      });

    await withTestServer(realServiceWithMockedGemini, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/requests/BR-1/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'Enterprise Billing Portal',
          originalRequest: 'We need a billing portal with monthly invoices.',
        }),
      });

      assert.equal(response.status, 502);
      const body = await response.json();
      assert.equal(body.code, 'EVIDENCE_VERIFICATION_FAILED');
      assert.ok(
        Array.isArray(body.details) &&
          body.details.some(
            (d: { code: string }) => d.code === 'QUOTE_NOT_FOUND_IN_SOURCE'
          )
      );
    });
  });

  it('10. returns 500 on unexpected server error without leaking internal stack or secrets', async () => {
    const mockExtract: ExtractBriefFn = async () => {
      throw new Error('Unexpected crash with secret AIzaSecretToken99999');
    };

    await withTestServer(mockExtract, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/requests/BR-1/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'Enterprise Billing Portal',
          originalRequest: 'Build a billing portal.',
        }),
      });

      assert.equal(response.status, 500);
      const rawText = await response.text();
      assert.equal(rawText.includes('AIzaSecretToken99999'), false);
      assert.equal(rawText.includes('at mockExtract'), false);
      const body = JSON.parse(rawText);
      assert.equal(body.code, 'INTERNAL_SERVER_ERROR');
    });
  });

  it('11. preserves existing GET /api/health returning HTTP 200', async () => {
    await withTestServer(undefined, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/health`);
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(healthResponseSchema.safeParse(body).success, true);
      assert.equal(body.status, 'ok');
    });
  });

  it('12. returns 502 with safe user-friendly message when configured model is not found (404)', async () => {
    const mockExtract: ExtractBriefFn = async () => {
      throw new AIProviderError({
        code: 'MODEL_NOT_FOUND',
        message: 'Configured AI model was not found or is unavailable on the provider.',
        statusCode: 404,
        provider: 'gemini',
      });
    };

    await withTestServer(mockExtract, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/requests/BR-1/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'Enterprise Billing Portal',
          originalRequest: 'Build a billing portal.',
        }),
      });

      assert.equal(response.status, 502);
      const body = await response.json();
      assert.equal(body.code, 'MODEL_NOT_FOUND');
      assert.equal(extractErrorResponseSchema.safeParse(body).success, true);
    });
  });

  it('13. returns 503 with safe redacted message for INVALID_API_KEY and PROVIDER_UNAVAILABLE', async () => {
    const invalidKeyExtract: ExtractBriefFn = async () => {
      throw new AIProviderError({
        code: 'INVALID_API_KEY',
        message: 'Raw secret gsk_ExposedShouldNotLeak',
        statusCode: 401,
        provider: 'gemini',
      });
    };

    await withTestServer(invalidKeyExtract, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/requests/BR-1/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'Enterprise Billing Portal',
          originalRequest: 'Build a billing portal.',
        }),
      });

      assert.equal(response.status, 503);
      const text = await response.text();
      assert.equal(text.includes('gsk_ExposedShouldNotLeak'), false);
      const body = JSON.parse(text);
      assert.equal(body.code, 'INVALID_API_KEY');
    });

    const unavailableExtract: ExtractBriefFn = async () => {
      throw new AIProviderError({
        code: 'PROVIDER_UNAVAILABLE',
        message: 'AI service is currently unavailable.',
        statusCode: 503,
        provider: 'gemini',
        retryable: true,
      });
    };

    await withTestServer(unavailableExtract, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/requests/BR-1/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'Enterprise Billing Portal',
          originalRequest: 'Build a billing portal.',
        }),
      });

      assert.equal(response.status, 503);
      const body = await response.json();
      assert.equal(body.code, 'PROVIDER_UNAVAILABLE');
    });
  });

  it('14. returns 502 for SCHEMA_VALIDATION_FAILED extraction errors', async () => {
    const mockExtract: ExtractBriefFn = async () => {
      throw new ExtractionError({
        code: 'SCHEMA_VALIDATION_FAILED',
        message: 'AI extraction output failed Zod schema validation.',
        statusCode: 422,
        details: [
          {
            code: 'INVALID_SCHEMA',
            field: 'functionalRequirements',
            message: 'Expected array.',
          },
        ],
      });
    };

    await withTestServer(mockExtract, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/requests/BR-1/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'Enterprise Billing Portal',
          originalRequest: 'Build a billing portal.',
        }),
      });

      assert.equal(response.status, 502);
      const body = await response.json();
      assert.equal(body.code, 'SCHEMA_VALIDATION_FAILED');
      assert.equal(extractErrorResponseSchema.safeParse(body).success, true);
    });
  });

  it('15. returns 200 { status: "ok", extraction } when Groq returns fenced nested JSON with omitted empty arrays', async () => {
    const { GroqProvider } = await import('../services/aiProvider.ts');

    const realServiceWithMockedGroq: ExtractBriefFn = (input, options) =>
      extractProjectBrief(input, {
        ...options,
        provider: new GroqProvider({
          apiKey: 'gsk_MockKeyForRouteRegression12345',
          fetchFn: async () =>
            new Response(
              JSON.stringify({
                choices: [
                  {
                    message: {
                      content: [
                        '```json',
                        JSON.stringify({
                          extraction: {
                            functionalRequirements: [
                              {
                                id: 'FR-01',
                                description: 'Support monthly invoices.',
                                sourceQuote: 'monthly invoices',
                                sourceType: 'original_request',
                                epistemicStatus: 'explicit',
                                confidence: 'high',
                              },
                            ],
                          },
                        }),
                        '```',
                      ].join('\n'),
                    },
                  },
                ],
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            ),
        }),
      });

    await withTestServer(realServiceWithMockedGroq, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/requests/BR-GROQ-ROUTE/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'Enterprise Billing Portal',
          originalRequest: 'We need a billing portal with monthly invoices.',
        }),
      });

      assert.equal(response.status, 200);
      const body = await response.json();
      const parsed = extractSuccessResponseSchema.safeParse(body);
      assert.equal(parsed.success, true);
      assert.equal(body.status, 'ok');
      assert.equal(body.extraction.requestId, 'BR-GROQ-ROUTE');
      assert.equal(body.extraction.provider, 'groq');
      assert.equal(body.extraction.functionalRequirements.length, 1);
    });
  });

  it('16. returns CORS headers on GET and OPTIONS /api/health for Netlify origin and rejects unauthorized origins', async () => {
    const netlifyOrigin = 'https://briefreadyclarityguard-360.netlify.app';
    const prevCors = process.env.CORS_ORIGIN;
    process.env.CORS_ORIGIN = `${netlifyOrigin}/`;

    try {
      const mockExtract: ExtractBriefFn = async () => {
        throw new Error('Not used in health/CORS test');
      };

      await withTestServer(mockExtract, async (baseUrl) => {
        const getRes = await fetch(`${baseUrl}/api/health`, {
          headers: { Origin: netlifyOrigin },
        });
        assert.equal(getRes.status, 200);
        assert.equal(getRes.headers.get('access-control-allow-origin'), netlifyOrigin);

        const optionsRes = await fetch(`${baseUrl}/api/health`, {
          method: 'OPTIONS',
          headers: {
            Origin: netlifyOrigin,
            'Access-Control-Request-Method': 'GET',
            'Access-Control-Request-Headers': 'Content-Type',
          },
        });
        assert.equal(optionsRes.status, 204);
        assert.equal(optionsRes.headers.get('access-control-allow-origin'), netlifyOrigin);
        assert.equal(optionsRes.headers.get('access-control-allow-methods'), 'GET,POST,OPTIONS');
        assert.equal(
          optionsRes.headers.get('access-control-allow-headers'),
          'Content-Type,Authorization'
        );

        const blockedRes = await fetch(`${baseUrl}/api/health`, {
          headers: { Origin: 'https://evil.example.com' },
        });
        assert.equal(blockedRes.status, 200);
        assert.equal(blockedRes.headers.get('access-control-allow-origin'), null);
      });
    } finally {
      if (prevCors === undefined) {
        delete process.env.CORS_ORIGIN;
      } else {
        process.env.CORS_ORIGIN = prevCors;
      }
    }
  });
});

