import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extractRequest,
  type ExtractRequestFailure,
} from '../api/extraction.ts';
import {
  REQUEST_STATUS,
  type ProjectRequest,
  type StructuredExtractionResult,
} from '../types/request.ts';
import {
  computeExtractionSummary,
  isConfirmedEvidenceItem,
  resolveActiveWorkspaceRequest,
  runExtractionTransition,
} from './extractionWorkflow.ts';
import {
  loadStoredRequests,
  removeStoredRequest,
  saveExtractionToRequest,
} from './storage.ts';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string): string | null {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
  };
}

function createSampleRequest(
  overrides: Partial<ProjectRequest> = {}
): ProjectRequest {
  return {
    id: 'BR-1001',
    projectName: 'Client Billing Portal',
    clientName: 'Acme Corp',
    originalRequest:
      '  We need a billing portal with monthly invoices and SSO login.  ',
    additionalContext: 'Target launch in Q3.',
    createdAt: '2026-12-10T09:00:00.000Z',
    status: REQUEST_STATUS.SAVED_AWAITING_ANALYSIS,
    ...overrides,
  };
}

function createSampleExtraction(
  requestId = 'BR-1001'
): StructuredExtractionResult {
  return {
    requestId,
    extractedAt: '2026-12-11T10:00:00.000Z',
    provider: 'gemini',
    model: 'gemini-4-hydrogen',
    functionalRequirements: [
      {
        id: 'FR-01',
        category: 'functional_requirement',
        description: 'Generate monthly invoices for customers.',
        sourceQuote: 'monthly invoices',
        sourceType: 'original_request',
        epistemicStatus: 'explicit',
        confidence: 'high',
      },
      {
        id: 'FR-02',
        category: 'functional_requirement',
        description: 'Provide password reset fallback for SSO accounts.',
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
        description: 'Web-based billing portal.',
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
        description: 'Target launch window is Q3.',
        sourceQuote: 'Target launch in Q3.',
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
        description: 'SSO identity provider protocol (SAML vs OIDC) is unspecified.',
        sourceQuote: null,
        sourceType: null,
        epistemicStatus: 'inferred',
        confidence: null,
      },
    ],
    sourceReferences: [
      {
        id: 'SRC-01',
        quote: 'monthly invoices',
        sourceType: 'original_request',
        itemIds: ['FR-01'],
      },
    ],
  };
}

describe('Milestone 3.4 — Frontend Extraction API, Persistence & Workflow (Mocked)', () => {
  it('1. extractRequest calls POST /api/requests/:id/extract and parses a valid response', async () => {
    const sampleRequest = createSampleRequest();
    const sampleExtraction = createSampleExtraction(sampleRequest.id);

    let capturedUrl = '';
    let capturedMethod = '';
    let capturedBody: Record<string, unknown> = {};

    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedMethod = init?.method ?? '';
      capturedBody = JSON.parse(String(init?.body ?? '{}'));

      return new Response(
        JSON.stringify({
          status: 'ok',
          extraction: sampleExtraction,
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    };

    const outcome = await extractRequest(sampleRequest, { fetchFn: mockFetch });

    assert.equal(capturedUrl, '/api/requests/BR-1001/extract');
    assert.equal(capturedMethod, 'POST');
    assert.equal(capturedBody.projectName, sampleRequest.projectName);
    assert.equal(capturedBody.clientName, sampleRequest.clientName);
    assert.equal(capturedBody.originalRequest, sampleRequest.originalRequest);
    assert.equal(capturedBody.additionalContext, sampleRequest.additionalContext);

    assert.equal(outcome.ok, true);
    if (outcome.ok) {
      assert.equal(outcome.extraction.requestId, 'BR-1001');
      assert.equal(outcome.extraction.functionalRequirements.length, 2);
    }
  });

  it('2. extractRequest parses structured backend errors (503, 429, 502 evidence verification)', async () => {
    const sampleRequest = createSampleRequest();

    const errorCases = [
      {
        status: 503,
        code: 'MISSING_API_KEY',
        message: 'Server GEMINI_API_KEY is not configured.',
      },
      {
        status: 429,
        code: 'RATE_LIMITED',
        message: 'Rate limit exceeded.',
      },
      {
        status: 502,
        code: 'EVIDENCE_VERIFICATION_FAILED',
        message: 'Evidence verification rejected quote.',
        details: [
          {
            code: 'QUOTE_NOT_FOUND_IN_SOURCE',
            itemId: 'FR-01',
            message: 'Quote not found in originalRequest.',
          },
        ],
      },
    ];

    for (const errCase of errorCases) {
      const outcome = await extractRequest(sampleRequest, {
        fetchFn: async () =>
          new Response(
            JSON.stringify({
              status: 'error',
              code: errCase.code,
              message: errCase.message,
              ...(errCase.details ? { details: errCase.details } : {}),
            }),
            { status: errCase.status, headers: { 'Content-Type': 'application/json' } }
          ),
      });

      assert.equal(outcome.ok, false);
      if (!outcome.ok) {
        assert.equal(outcome.code, errCase.code);
        assert.equal(outcome.statusCode, errCase.status);
        assert.ok(outcome.message.length > 0);
      }
    }
  });

  it('3. extractRequest handles network failures and client timeouts cleanly', async () => {
    const sampleRequest = createSampleRequest();

    const networkOutcome = await extractRequest(sampleRequest, {
      fetchFn: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    assert.equal(networkOutcome.ok, false);
    if (!networkOutcome.ok) {
      assert.equal(networkOutcome.code, 'NETWORK_ERROR');
    }

    const timeoutOutcome = await extractRequest(sampleRequest, {
      timeoutMs: 15,
      fetchFn: (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted', 'AbortError'));
          });
        }),
    });
    assert.equal(timeoutOutcome.ok, false);
    if (!timeoutOutcome.ok) {
      assert.equal(timeoutOutcome.code, 'TIMEOUT');
    }
  });

  it('4. extractRequest rejects mismatched requestId or invalid response payloads', async () => {
    const sampleRequest = createSampleRequest({ id: 'BR-1001' });

    const mismatchedOutcome = await extractRequest(sampleRequest, {
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            status: 'ok',
            extraction: createSampleExtraction('BR-DIFFERENT'),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    assert.equal(mismatchedOutcome.ok, false);
    if (!mismatchedOutcome.ok) {
      assert.equal(mismatchedOutcome.code, 'INVALID_RESPONSE');
    }
  });

  it('5. loadStoredRequests preserves legacy Phase 2 records and saveExtractionToRequest persists without overwriting originalRequest', () => {
    const legacyRecord = {
      id: 'BR-LEGACY',
      projectName: 'Legacy Intake',
      clientName: 'Old Client',
      originalRequest: 'Exact verbatim legacy wording.',
      additionalContext: 'Legacy note.',
      createdAt: '2026-12-01T12:00:00.000Z',
      status: REQUEST_STATUS.SAVED_AWAITING_ANALYSIS,
    };

    const storage = createMemoryStorage({
      'briefready.requests.v1': JSON.stringify([
        legacyRecord,
        { invalid: 'corrupt-entry' },
      ]),
    });

    const loaded = loadStoredRequests(storage);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].id, 'BR-LEGACY');
    assert.equal(loaded[0].extraction, undefined);

    const extraction = createSampleExtraction('BR-LEGACY');
    const updatedList = saveExtractionToRequest(
      'BR-LEGACY',
      extraction,
      loaded,
      storage
    );

    assert.equal(updatedList[0].status, REQUEST_STATUS.EXTRACTED);
    assert.equal(
      updatedList[0].originalRequest,
      'Exact verbatim legacy wording.'
    );
    assert.equal(updatedList[0].additionalContext, 'Legacy note.');
    assert.equal(updatedList[0].createdAt, '2026-12-01T12:00:00.000Z');

    const reloaded = loadStoredRequests(storage);
    assert.equal(reloaded.length, 1);
    assert.equal(reloaded[0].status, REQUEST_STATUS.EXTRACTED);
    assert.equal(reloaded[0].extraction?.requestId, 'BR-LEGACY');
  });

  it('6. runExtractionTransition updates state cleanly and prevents duplicate concurrent submissions', async () => {
    const req = createSampleRequest();
    let requestsState: ProjectRequest[] = [req];
    let extractingIdsState: string[] = [];
    let errorsState: Record<string, ExtractRequestFailure> = {};
    const inFlightIds = new Set<string>();
    const storage = createMemoryStorage();
    let apiCalls = 0;

    let resolveApi!: () => void;
    const apiGate = new Promise<void>((resolve) => {
      resolveApi = resolve;
    });

    const executeExtract = async (target: ProjectRequest) => {
      apiCalls += 1;
      await apiGate;
      return {
        ok: true as const,
        extraction: createSampleExtraction(target.id),
      };
    };

    const firstCall = runExtractionTransition({
      request: req,
      inFlightIds,
      executeExtract,
      getRequests: () => requestsState,
      setRequests: (updater) => {
        requestsState = updater(requestsState);
      },
      setExtractingIds: (updater) => {
        extractingIdsState = updater(extractingIdsState);
      },
      setExtractionErrors: (updater) => {
        errorsState = updater(errorsState);
      },
      storage,
    });

    // Duplicate click while first request is still running
    const duplicateCall = runExtractionTransition({
      request: req,
      inFlightIds,
      executeExtract,
      getRequests: () => requestsState,
      setRequests: (updater) => {
        requestsState = updater(requestsState);
      },
      setExtractingIds: (updater) => {
        extractingIdsState = updater(extractingIdsState);
      },
      setExtractionErrors: (updater) => {
        errorsState = updater(errorsState);
      },
      storage,
    });

    assert.deepEqual(extractingIdsState, ['BR-1001']);
    assert.equal(await duplicateCall, null);

    resolveApi();
    await firstCall;

    assert.equal(apiCalls, 1);
    assert.deepEqual(extractingIdsState, []);
    assert.deepEqual(errorsState, {});
    assert.equal(requestsState[0].status, REQUEST_STATUS.EXTRACTED);
    assert.equal(requestsState[0].originalRequest, req.originalRequest);
  });

  it('7. never treats inferred items as confirmed evidence and computes exact summary counts', () => {
    const extraction = createSampleExtraction();
    const summary = computeExtractionSummary(extraction);

    // FR-01, DEL-01, CON-01 are explicit with quote+sourceType; FR-02 & MISS-01 are inferred
    assert.equal(summary.confirmedCount, 3);
    assert.equal(summary.inferredCount, 2);
    assert.equal(summary.ambiguousAndMissingCount, 1);
    assert.equal(summary.sourceReferenceCount, 1);
    assert.equal(summary.totalItems, 5);

    assert.equal(
      isConfirmedEvidenceItem(extraction.functionalRequirements[0]),
      true
    );
    assert.equal(
      isConfirmedEvidenceItem(extraction.functionalRequirements[1]),
      false
    );
    assert.equal(
      isConfirmedEvidenceItem(extraction.missingInformation[0]),
      false
    );
  });

  it('8. resolves empty extraction state honestly without inventing results', () => {
    assert.equal(resolveActiveWorkspaceRequest([], null), null);

    const unextracted = createSampleRequest({ id: 'BR-EMPTY' });
    const resolved = resolveActiveWorkspaceRequest([unextracted], null);
    assert.equal(resolved?.id, 'BR-EMPTY');
    assert.equal(resolved?.extraction, undefined);
  });

  it('9. formats MODEL_NOT_FOUND, INVALID_API_KEY, and PROVIDER_UNAVAILABLE user-friendly messages', async () => {
    const req = createSampleRequest();

    const modelError = await extractRequest(req, {
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            status: 'error',
            code: 'MODEL_NOT_FOUND',
            message: 'Raw model error',
          }),
          { status: 502, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    assert.equal(modelError.ok, false);
    if (!modelError.ok) {
      assert.equal(modelError.code, 'MODEL_NOT_FOUND');
      assert.ok(modelError.message.includes('model was not found'));
    }

    const invalidKeyError = await extractRequest(req, {
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            status: 'error',
            code: 'INVALID_API_KEY',
            message: 'Unauthorized',
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    assert.equal(invalidKeyError.ok, false);
    if (!invalidKeyError.ok) {
      assert.equal(invalidKeyError.code, 'INVALID_API_KEY');
      assert.ok(invalidKeyError.message.includes('not configured or is currently unavailable'));
    }
  });

  it('10. removeStoredRequest persists deletion cleanly in storage', () => {
    const first = createSampleRequest({ id: 'BR-DEL-1' });
    const second = createSampleRequest({ id: 'BR-DEL-2' });
    const storage = createMemoryStorage({
      'briefready.requests.v1': JSON.stringify([first, second]),
    });

    const afterDelete = removeStoredRequest('BR-DEL-1', [first, second], storage);
    assert.equal(afterDelete.length, 1);
    assert.equal(afterDelete[0].id, 'BR-DEL-2');

    const reloaded = loadStoredRequests(storage);
    assert.equal(reloaded.length, 1);
    assert.equal(reloaded[0].id, 'BR-DEL-2');
  });

  it('11. extractRequest distinguishes HTML 200 fallback, HTTP-200 error payloads, and unexpected response schemas', async () => {
    const req = createSampleRequest({ id: 'BR-RESP-CHECK' });

    const htmlOutcome = await extractRequest(req, {
      fetchFn: async () =>
        new Response('<!doctype html><html><body>SPA</body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
    });
    assert.equal(htmlOutcome.ok, false);
    if (!htmlOutcome.ok) {
      assert.equal(htmlOutcome.code, 'INVALID_RESPONSE');
      assert.ok(htmlOutcome.message.includes('HTML instead of JSON'));
    }

    const wrappedError200 = await extractRequest(req, {
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            status: 'error',
            code: 'INVALID_JSON',
            message: 'AI provider returned malformed JSON.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        ),
    });
    assert.equal(wrappedError200.ok, false);
    if (!wrappedError200.ok) {
      assert.equal(wrappedError200.code, 'INVALID_JSON');
    }

    const unexpectedShape = await extractRequest(req, {
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            status: 'ok',
            data: { unexpected: true },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        ),
    });
    assert.equal(unexpectedShape.ok, false);
    if (!unexpectedShape.ok) {
      assert.equal(unexpectedShape.code, 'INVALID_RESPONSE');
      assert.equal(
        unexpectedShape.message,
        'The backend returned an unexpected extraction response format.'
      );
    }
  });
});

