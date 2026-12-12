import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AIProviderError,
  GeminiProvider,
  GroqProvider,
  createConfiguredAIProvider,
} from './aiProvider.ts';
import {
  ExtractionError,
  extractProjectBrief,
  type ExtractionServiceInput,
} from './extractionService.ts';

function createSampleInput(): ExtractionServiceInput {
  return Object.freeze({
    requestId: 'BR-GROQ-01',
    projectName: 'Logistics Dispatch Portal',
    clientName: 'Northstar Freight',
    originalRequest:
      'Dispatchers need a web dashboard to assign drivers and export daily trip CSV files.',
    additionalContext: 'Target launch window is Q3 2026.',
  });
}

describe('Phase 3 Provider Consistency — GroqProvider (Mocked)', () => {
  it('1. defaults to openai/gpt-oss-120b and completes structured extraction via OpenAI-compatible JSON mode', async () => {
    const input = createSampleInput();
    let capturedUrl = '';
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: Record<string, unknown> = {};

    const provider = new GroqProvider({
      apiKey: 'gsk_MockGroqApiKeyForTestingOnly123456',
      fetchFn: async (url, init) => {
        capturedUrl = String(url);
        capturedHeaders = (init?.headers as Record<string, string>) ?? {};
        capturedBody = JSON.parse(String(init?.body ?? '{}'));

        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    functionalRequirements: [
                      {
                        id: 'FR-01',
                        category: 'functional_requirement',
                        description: 'Assign drivers and export daily trip CSV files.',
                        sourceQuote: 'assign drivers and export daily trip CSV files.',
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
                        description: 'Web dashboard for dispatchers.',
                        sourceQuote: 'web dashboard',
                        sourceType: 'original_request',
                        epistemicStatus: 'explicit',
                        confidence: 'high',
                      },
                    ],
                    constraints: [
                      {
                        id: 'CON-01',
                        category: 'constraint',
                        description: 'Target launch window is Q3 2026.',
                        sourceQuote: 'Target launch window is Q3 2026.',
                        sourceType: 'additional_context',
                        epistemicStatus: 'explicit',
                        confidence: 'high',
                      },
                    ],
                    ambiguousStatements: [],
                    missingInformation: [
                      {
                        id: 'MISS-01',
                        category: 'missing_information',
                        description: 'CSV column schema is not defined.',
                        sourceQuote: null,
                        sourceType: null,
                        epistemicStatus: 'inferred',
                        confidence: null,
                      },
                    ],
                    sourceReferences: [
                      {
                        id: 'SRC-01',
                        quote: 'assign drivers and export daily trip CSV files.',
                        sourceType: 'original_request',
                        itemIds: ['FR-01'],
                      },
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      },
    });

    assert.equal(provider.name, 'groq');
    assert.equal(provider.model, 'openai/gpt-oss-120b');

    const outcome = await extractProjectBrief(input, { provider });

    assert.equal(
      capturedUrl,
      'https://api.groq.com/openai/v1/chat/completions'
    );
    assert.equal(
      capturedHeaders.Authorization,
      'Bearer gsk_MockGroqApiKeyForTestingOnly123456'
    );
    assert.equal(capturedBody.model, 'openai/gpt-oss-120b');
    assert.deepEqual(capturedBody.response_format, { type: 'json_object' });
    assert.equal(outcome.extraction.provider, 'groq');
    assert.equal(outcome.extraction.model, 'openai/gpt-oss-120b');
    assert.equal(outcome.confirmedRequirements.length, 3);
    assert.equal(outcome.inferredSuggestions.length, 1);
  });

  it('2. fails with MISSING_API_KEY (503) when GROQ_API_KEY is absent', async () => {
    const input = createSampleInput();
    const provider = new GroqProvider({ apiKey: '' });

    await assert.rejects(
      () => extractProjectBrief(input, { provider }),
      (err: unknown) =>
        err instanceof AIProviderError &&
        err.code === 'MISSING_API_KEY' &&
        err.statusCode === 503 &&
        err.provider === 'groq'
    );
  });

  it('3. classifies 401/403 as INVALID_API_KEY and redacts gsk_ and raw key secrets', async () => {
    const input = createSampleInput();
    const mockSecret = 'gsk_RealLookingMockSecret999888777';

    const provider = new GroqProvider({
      apiKey: mockSecret,
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            error: {
              message: `Invalid API Key provided: Bearer ${mockSecret}`,
            },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider }),
      (err: unknown) =>
        err instanceof AIProviderError &&
        err.code === 'INVALID_API_KEY' &&
        err.statusCode === 401 &&
        !err.message.includes(mockSecret)
    );
  });

  it('4. classifies HTTP 429 rate limits as RATE_LIMITED', async () => {
    const input = createSampleInput();
    const provider = new GroqProvider({
      apiKey: 'gsk_MockKey123456',
      fetchFn: async () =>
        new Response(
          JSON.stringify({ error: { message: 'Rate limit reached for tokens per minute' } }),
          { status: 429, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider }),
      (err: unknown) =>
        err instanceof AIProviderError &&
        err.code === 'RATE_LIMITED' &&
        err.statusCode === 429 &&
        err.retryable === true
    );
  });

  it('5. classifies HTTP 404 model errors as MODEL_NOT_FOUND', async () => {
    const input = createSampleInput();
    const provider = new GroqProvider({
      apiKey: 'gsk_MockKey123456',
      model: 'nonexistent-groq-model',
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            error: {
              message: 'The model `nonexistent-groq-model` does not exist or you do not have access to it.',
            },
          }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider }),
      (err: unknown) =>
        err instanceof AIProviderError &&
        err.code === 'MODEL_NOT_FOUND' &&
        err.statusCode === 404
    );
  });

  it('6. handles HTTP 503 / network unavailability as PROVIDER_UNAVAILABLE and timeouts as TIMEOUT', async () => {
    const input = createSampleInput();

    const unavailableProvider = new GroqProvider({
      apiKey: 'gsk_MockKey123456',
      fetchFn: async () =>
        new Response(JSON.stringify({ error: { message: 'Service temporarily unavailable' } }), {
          status: 503,
        }),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider: unavailableProvider }),
      (err: unknown) =>
        err instanceof AIProviderError &&
        err.code === 'PROVIDER_UNAVAILABLE' &&
        err.statusCode === 503
    );

    const timeoutProvider = new GroqProvider({
      apiKey: 'gsk_MockKey123456',
      defaultTimeoutMs: 20,
      fetchFn: (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortErr = new Error('Aborted');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        }),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider: timeoutProvider, timeoutMs: 20 }),
      (err: unknown) =>
        err instanceof AIProviderError &&
        err.code === 'TIMEOUT' &&
        err.statusCode === 504
    );
  });

  it('7. rejects fabricated quotations from Groq responses via Phase 3.1 verification', async () => {
    const input = createSampleInput();
    const provider = new GroqProvider({
      apiKey: 'gsk_MockKey123456',
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    functionalRequirements: [
                      {
                        id: 'FR-FAKE',
                        category: 'functional_requirement',
                        description: 'Support real-time GPS tracking.',
                        sourceQuote: 'real-time GPS tracking',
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
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider }),
      (err: unknown) =>
        err instanceof ExtractionError &&
        err.code === 'EVIDENCE_VERIFICATION_FAILED'
    );
  });

  it('8. selects GroqProvider or GeminiProvider cleanly in createConfiguredAIProvider()', () => {
    const groq = createConfiguredAIProvider('groq');
    assert.ok(groq instanceof GroqProvider);
    assert.equal(groq.name, 'groq');
    assert.equal(groq.model, 'openai/gpt-oss-120b');

    const gemini = createConfiguredAIProvider('gemini');
    assert.ok(gemini instanceof GeminiProvider);
    assert.equal(gemini.name, 'gemini');
  });

  it('9. parses Groq content-part arrays, markdown fences with prose, nested wrappers, and omitted empty arrays while preserving strict evidence verification', async () => {
    const input = createSampleInput();

    const fencedNestedProvider = new GroqProvider({
      apiKey: 'gsk_MockKey123456',
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: [
                    { type: 'reasoning', text: 'Analyzing the brief carefully.' },
                    {
                      type: 'text',
                      text: [
                        '<think>Checking exact quotes.</think>',
                        'Here is your structured extraction:',
                        '```json',
                        JSON.stringify({
                          status: 'ok',
                          extraction: {
                            functionalRequirements: [
                              {
                                id: 'FR-01',
                                description:
                                  'Assign drivers and export daily trip CSV files.',
                                sourceQuote:
                                  'assign drivers and export daily trip CSV files.',
                                sourceType: 'original_request',
                                epistemicStatus: 'explicit',
                              },
                            ],
                            missingInformation: [
                              {
                                id: 'MISS-01',
                                description: 'CSV export delimiter is unspecified.',
                                epistemicStatus: 'inferred',
                              },
                            ],
                          },
                        }),
                        '```',
                      ].join('\n'),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    const outcome = await extractProjectBrief(input, {
      provider: fencedNestedProvider,
    });

    assert.equal(outcome.extraction.provider, 'groq');
    assert.equal(outcome.extraction.functionalRequirements.length, 1);
    assert.equal(
      outcome.extraction.functionalRequirements[0].category,
      'functional_requirement'
    );
    assert.equal(outcome.extraction.functionalRequirements[0].confidence, null);
    assert.deepEqual(outcome.extraction.nonFunctionalRequirements, []);
    assert.deepEqual(outcome.extraction.deliverables, []);
    assert.deepEqual(outcome.extraction.constraints, []);
    assert.deepEqual(outcome.extraction.ambiguousStatements, []);
    assert.equal(outcome.extraction.missingInformation.length, 1);
    assert.equal(outcome.extraction.missingInformation[0].sourceQuote, null);
    assert.equal(outcome.extraction.missingInformation[0].sourceType, null);
    assert.deepEqual(outcome.extraction.sourceReferences, []);
  });

  it('10. handles Groq message.parsed objects and classifies refusal responses as INVALID_RESPONSE', async () => {
    const input = createSampleInput();

    const parsedProvider = new GroqProvider({
      apiKey: 'gsk_MockKey123456',
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: null,
                  parsed: {
                    functionalRequirements: [
                      {
                        id: 'FR-01',
                        category: 'functional_requirement',
                        description: 'Assign drivers.',
                        sourceQuote: 'assign drivers',
                        sourceType: 'original_request',
                        epistemicStatus: 'explicit',
                        confidence: 'high',
                      },
                    ],
                  },
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    const outcome = await extractProjectBrief(input, { provider: parsedProvider });
    assert.equal(outcome.extraction.functionalRequirements.length, 1);

    const refusalProvider = new GroqProvider({
      apiKey: 'gsk_MockKey123456',
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: null,
                  refusal: 'Policy refusal for test',
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    await assert.rejects(
      () => extractProjectBrief(input, { provider: refusalProvider }),
      (err: unknown) =>
        err instanceof AIProviderError &&
        err.code === 'INVALID_RESPONSE' &&
        err.message.includes('Policy refusal for test')
    );
  });
});
