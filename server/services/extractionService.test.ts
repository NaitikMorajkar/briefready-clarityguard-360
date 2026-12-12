import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AIProviderError,
  GeminiProvider,
  type GeminiClientLike,
} from './aiProvider.ts';
import {
  ExtractionError,
  extractProjectBrief,
  type ExtractionServiceInput,
} from './extractionService.ts';

function createSampleInput(): ExtractionServiceInput {
  return Object.freeze({
    requestId: 'BR-2026',
    projectName: 'Client Onboarding Portal',
    clientName: 'Northstar Logistics',
    originalRequest:
      '  Clients must be able to upload PDF compliance documents and track approval status online. Delivery includes a web portal.  ',
    additionalContext:
      'Target launch is Q2 2026 with a maximum budget of $35,000.',
  });
}

function createMockGeminiClient(
  handler: Parameters<GeminiClientLike['models']['generateContent']>[0] extends infer P
    ? (params: P) => Promise<{ text?: string }>
    : never
): (apiKey: string) => GeminiClientLike {
  return () => ({
    models: {
      generateContent: handler,
    },
  });
}

describe('Milestone 3.2 — GeminiProvider & ExtractionService (Mocked)', () => {
  it('1. performs successful structured extraction with separate sources and verified evidence', async () => {
    const input = createSampleInput();
    let capturedPrompt = '';

    const provider = new GeminiProvider({
      apiKey: 'mock-test-key',
      model: 'gemini-4-hydrogen',
      clientFactory: createMockGeminiClient(async (params) => {
        capturedPrompt = params.contents;
        return {
          text: JSON.stringify({
            functionalRequirements: [
              {
                id: 'FR-01',
                category: 'functional_requirement',
                description: 'Clients can upload PDF compliance documents.',
                sourceQuote: 'Clients must be able to upload PDF compliance documents',
                sourceType: 'original_request',
                epistemicStatus: 'explicit',
                confidence: 'high',
              },
              {
                id: 'FR-02',
                category: 'functional_requirement',
                description: 'Email notifications may be useful after approval.',
                sourceQuote: null,
                sourceType: null,
                epistemicStatus: 'inferred',
                confidence: 'medium',
              },
            ],
            nonFunctionalRequirements: [],
            deliverables: [
              {
                id: 'DEL-01',
                category: 'deliverable',
                description: 'A client-facing web portal.',
                sourceQuote: 'Delivery includes a web portal.',
                sourceType: 'original_request',
                epistemicStatus: 'explicit',
                confidence: 'high',
              },
            ],
            constraints: [
              {
                id: 'CON-01',
                category: 'constraint',
                description: 'Maximum project budget is $35,000.',
                sourceQuote: 'maximum budget of $35,000.',
                sourceType: 'additional_context',
                epistemicStatus: 'explicit',
                confidence: 'high',
              },
            ],
            ambiguousStatements: [],
            missingInformation: [
              {
                id: 'GAP-01',
                category: 'missing_information',
                description: 'Maximum upload file size limit is not specified.',
                sourceQuote: null,
                sourceType: null,
                epistemicStatus: 'inferred',
                confidence: 'high',
              },
            ],
            sourceReferences: [
              {
                id: 'SRC-01',
                quote: 'Clients must be able to upload PDF compliance documents',
                sourceType: 'original_request',
                itemIds: ['FR-01'],
              },
              {
                id: 'SRC-02',
                quote: 'maximum budget of $35,000.',
                sourceType: 'additional_context',
                itemIds: ['CON-01'],
              },
            ],
          }),
        };
      }),
    });

    const outcome = await extractProjectBrief(input, { provider });

    // Prompt keeps originalRequest and additionalContext clearly separated
    assert.ok(capturedPrompt.includes('<ORIGINAL_CLIENT_REQUEST sourceType="original_request">'));
    assert.ok(capturedPrompt.includes('<ADDITIONAL_CONTEXT sourceType="additional_context">'));

    assert.equal(outcome.extraction.requestId, 'BR-2026');
    assert.equal(outcome.extraction.provider, 'gemini');
    assert.equal(outcome.extraction.model, 'gemini-4-hydrogen');

    // Inferred items must never be marked as confirmed requirements
    assert.equal(outcome.confirmedRequirements.length, 3);
    assert.ok(outcome.confirmedRequirements.every((item) => item.epistemicStatus === 'explicit'));
    assert.equal(outcome.inferredSuggestions.length, 2);
    assert.ok(outcome.inferredSuggestions.some((item) => item.id === 'FR-02'));
    assert.ok(outcome.inferredSuggestions.some((item) => item.id === 'GAP-01'));
  });

  it('2. fails with MISSING_API_KEY when GEMINI_API_KEY is absent', async () => {
    const input = createSampleInput();
    const provider = new GeminiProvider({ apiKey: '' });

    await assert.rejects(
      () => extractProjectBrief(input, { provider }),
      (err: unknown) =>
        err instanceof AIProviderError &&
        err.code === 'MISSING_API_KEY' &&
        err.statusCode === 503
    );
  });

  it('3. rejects invalid provider responses (empty body or schema-invalid JSON)', async () => {
    const input = createSampleInput();

    const emptyProvider = new GeminiProvider({
      apiKey: 'mock-test-key',
      clientFactory: createMockGeminiClient(async () => ({ text: '   ' })),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider: emptyProvider }),
      (err: unknown) =>
        err instanceof AIProviderError &&
        err.code === 'INVALID_RESPONSE' &&
        err.statusCode === 502
    );

    const incompleteSchemaProvider = new GeminiProvider({
      apiKey: 'mock-test-key',
      clientFactory: createMockGeminiClient(async () => ({
        text: JSON.stringify({ functionalRequirements: [] }),
      })),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider: incompleteSchemaProvider }),
      (err: unknown) =>
        err instanceof ExtractionError &&
        err.code === 'SCHEMA_VALIDATION_FAILED' &&
        err.statusCode === 422
    );
  });

  it('4. rejects malformed JSON returned by the AI provider', async () => {
    const input = createSampleInput();
    const provider = new GeminiProvider({
      apiKey: 'mock-test-key',
      clientFactory: createMockGeminiClient(async () => ({
        text: '{ "functionalRequirements": [ invalid json',
      })),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider }),
      (err: unknown) =>
        err instanceof ExtractionError &&
        err.code === 'INVALID_JSON' &&
        err.statusCode === 422
    );
  });

  it('5. rejects fabricated quotations via Phase 3.1 evidence verification', async () => {
    const input = createSampleInput();
    const provider = new GeminiProvider({
      apiKey: 'mock-test-key',
      clientFactory: createMockGeminiClient(async () => ({
        text: JSON.stringify({
          functionalRequirements: [
            {
              id: 'FR-FAKE',
              category: 'functional_requirement',
              description: 'Clients can upload Word documents.',
              sourceQuote: 'Clients must be able to upload Word documents',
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
      })),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider }),
      (err: unknown) =>
        err instanceof ExtractionError &&
        err.code === 'EVIDENCE_VERIFICATION_FAILED' &&
        err.details.some(
          (detail) =>
            detail.code === 'QUOTE_NOT_FOUND_IN_SOURCE' && detail.itemId === 'FR-FAKE'
        )
    );
  });

  it('6. handles request timeouts cleanly with TIMEOUT error', async () => {
    const input = createSampleInput();
    const provider = new GeminiProvider({
      apiKey: 'mock-test-key',
      defaultTimeoutMs: 25,
      clientFactory: createMockGeminiClient(
        () =>
          new Promise((resolve) => {
            setTimeout(() => resolve({ text: '{}' }), 250);
          })
      ),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider, timeoutMs: 25 }),
      (err: unknown) =>
        err instanceof AIProviderError &&
        err.code === 'TIMEOUT' &&
        err.statusCode === 504
    );
  });

  it('7. handles provider errors (invalid key, rate limit, unavailable) and redacts secrets', async () => {
    const input = createSampleInput();
    const secretLikeKey = 'AIzaSyMockSecretValue1234567890';

    const invalidKeyProvider = new GeminiProvider({
      apiKey: secretLikeKey,
      clientFactory: createMockGeminiClient(async () => {
        const err = new Error(`API_KEY_INVALID for key ${secretLikeKey}`) as Error & {
          status?: number;
        };
        err.status = 400;
        throw err;
      }),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider: invalidKeyProvider }),
      (err: unknown) =>
        err instanceof AIProviderError &&
        err.code === 'INVALID_API_KEY' &&
        err.statusCode === 401 &&
        !err.message.includes(secretLikeKey)
    );

    const rateLimitProvider = new GeminiProvider({
      apiKey: 'mock-test-key',
      clientFactory: createMockGeminiClient(async () => {
        const err = new Error('RESOURCE_EXHAUSTED: rate limit reached') as Error & {
          status?: number;
        };
        err.status = 429;
        throw err;
      }),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider: rateLimitProvider }),
      (err: unknown) =>
        err instanceof AIProviderError &&
        err.code === 'RATE_LIMITED' &&
        err.statusCode === 429 &&
        err.retryable === true
    );

    const unavailableProvider = new GeminiProvider({
      apiKey: 'mock-test-key',
      clientFactory: createMockGeminiClient(async () => {
        const err = new Error('Service Unavailable') as Error & { status?: number };
        err.status = 503;
        throw err;
      }),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider: unavailableProvider }),
      (err: unknown) =>
        err instanceof AIProviderError &&
        err.code === 'PROVIDER_UNAVAILABLE' &&
        err.statusCode === 503 &&
        err.retryable === true
    );
  });

  it('8. preserves the original client request verbatim without trimming or mutation', async () => {
    const rawOriginal =
      '  Clients must be able to upload PDF compliance documents.\nPreserve exact spacing!  ';
    const frozenInput: ExtractionServiceInput = Object.freeze({
      requestId: 'BR-PRESERVE-32',
      projectName: 'Verbatim Test',
      originalRequest: rawOriginal,
    });

    const provider = new GeminiProvider({
      apiKey: 'mock-test-key',
      clientFactory: createMockGeminiClient(async () => ({
        text: JSON.stringify({
          functionalRequirements: [
            {
              id: 'FR-01',
              category: 'functional_requirement',
              description: 'Upload PDF compliance documents.',
              sourceQuote: 'Clients must be able to upload PDF compliance documents.',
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
      })),
    });

    const outcome = await extractProjectBrief(frozenInput, { provider });

    assert.equal(outcome.preservedOriginalRequest, rawOriginal);
    assert.equal(frozenInput.originalRequest, rawOriginal);
  });

  it('9. classifies HTTP 404 model errors as MODEL_NOT_FOUND and redacts gsk_ secrets', async () => {
    const input = createSampleInput();
    const gskSecret = 'gsk_MockSecretKeyValue1234567890';

    const modelNotFoundProvider = new GeminiProvider({
      apiKey: gskSecret,
      model: 'missing-model-id',
      clientFactory: createMockGeminiClient(async () => {
        const err = new Error(`models/missing-model-id is not found (${gskSecret})`) as Error & {
          status?: number;
        };
        err.status = 404;
        throw err;
      }),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider: modelNotFoundProvider }),
      (err: unknown) =>
        err instanceof AIProviderError &&
        err.code === 'MODEL_NOT_FOUND' &&
        err.statusCode === 404 &&
        !err.message.includes(gskSecret)
    );
  });

  it('10. unwraps double-stringified nested JSON and prose-wrapped markdown fences without weakening evidence verification', async () => {
    const input = createSampleInput();

    const nestedStringifiedProvider = new GeminiProvider({
      apiKey: 'mock-test-key',
      clientFactory: createMockGeminiClient(async () => ({
        text: JSON.stringify(
          JSON.stringify({
            result: {
              data: {
                functionalRequirements: [
                  {
                    id: 'FR-01',
                    description: 'Clients can upload PDF compliance documents.',
                    sourceQuote: 'Clients must be able to upload PDF compliance documents',
                    sourceType: 'original_request',
                    epistemicStatus: 'explicit',
                  },
                ],
              },
            },
          })
        ),
      })),
    });

    const outcome = await extractProjectBrief(input, {
      provider: nestedStringifiedProvider,
    });
    assert.equal(outcome.confirmedRequirements.length, 1);
    assert.equal(outcome.confirmedRequirements[0].id, 'FR-01');

    // Explicit item missing sourceQuote must still be rejected by evidence verification
    const explicitMissingQuoteProvider = new GeminiProvider({
      apiKey: 'mock-test-key',
      clientFactory: createMockGeminiClient(async () => ({
        text: [
          'Extraction output:',
          '```json',
          JSON.stringify({
            extraction: {
              functionalRequirements: [
                {
                  id: 'FR-NO-QUOTE',
                  description: 'Must support PDF upload.',
                  epistemicStatus: 'explicit',
                },
              ],
            },
          }),
          '```',
        ].join('\n'),
      })),
    });

    await assert.rejects(
      () =>
        extractProjectBrief(input, {
          provider: explicitMissingQuoteProvider,
        }),
      (err: unknown) =>
        err instanceof ExtractionError &&
        err.code === 'EVIDENCE_VERIFICATION_FAILED' &&
        err.details.some(
          (detail) =>
            detail.code === 'MISSING_EXPLICIT_QUOTATION' &&
            detail.itemId === 'FR-NO-QUOTE'
        )
    );
  });
});

