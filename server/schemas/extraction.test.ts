import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canPresentAsConfirmedRequirement,
  structuredExtractionResultSchema,
  verifyExtractionEvidence,
  type ExtractionSources,
  type StructuredExtractionResult,
} from './extraction.ts';

function createBaseSources(): ExtractionSources {
  return {
    originalRequest:
      'Clients must be able to upload PDF compliance documents and track review status in real time. Delivery includes a web portal.',
    additionalContext:
      'Target launch is Q2 2026 with a maximum phase-1 budget of $35,000.',
  };
}

function createEmptyResult(): StructuredExtractionResult {
  return {
    requestId: 'BR-1001',
    extractedAt: '2026-12-11T10:00:00.000Z',
    provider: 'google-gemini',
    model: 'gemini-4-hydrogen',
    functionalRequirements: [],
    nonFunctionalRequirements: [],
    deliverables: [],
    constraints: [],
    ambiguousStatements: [],
    missingInformation: [],
    sourceReferences: [],
  };
}

describe('Milestone 3.1 — Structured Extraction Schema & Evidence Verification', () => {
  it('1. accepts a valid explicit requirement with exact originalRequest quotation', () => {
    const sources = createBaseSources();
    const payload = createEmptyResult();

    payload.functionalRequirements.push({
      id: 'FR-01',
      category: 'functional_requirement',
      description: 'Allow clients to upload PDF compliance documents.',
      sourceQuote: 'Clients must be able to upload PDF compliance documents',
      sourceType: 'original_request',
      epistemicStatus: 'explicit',
      confidence: 'high',
    });

    payload.sourceReferences.push({
      id: 'SRC-01',
      quote: 'Clients must be able to upload PDF compliance documents',
      sourceType: 'original_request',
      itemIds: ['FR-01'],
    });

    const outcome = verifyExtractionEvidence(payload, sources);

    assert.equal(outcome.valid, true);
    assert.equal(outcome.errors.length, 0);
    assert.equal(outcome.confirmedRequirements.length, 1);
    assert.equal(outcome.confirmedRequirements[0].id, 'FR-01');
    assert.equal(
      canPresentAsConfirmedRequirement(outcome.confirmedRequirements[0]),
      true
    );
  });

  it('2. accepts a valid inferred suggestion and never classifies it as a confirmed requirement', () => {
    const sources = createBaseSources();
    const payload = createEmptyResult();

    payload.nonFunctionalRequirements.push({
      id: 'NFR-01',
      category: 'non_functional_requirement',
      description: 'Role-based access control may be needed for compliance reviewers.',
      sourceQuote: null,
      sourceType: null,
      epistemicStatus: 'inferred',
      confidence: 'medium',
    });

    const outcome = verifyExtractionEvidence(payload, sources);

    assert.equal(outcome.valid, true);
    assert.equal(outcome.confirmedRequirements.length, 0);
    assert.equal(outcome.inferredSuggestions.length, 1);
    assert.equal(outcome.inferredSuggestions[0].id, 'NFR-01');
    assert.equal(
      canPresentAsConfirmedRequirement(outcome.inferredSuggestions[0]),
      false
    );
  });

  it('3. accepts a valid additional-context quotation checked strictly against additionalContext', () => {
    const sources = createBaseSources();
    const payload = createEmptyResult();

    payload.constraints.push({
      id: 'CON-01',
      category: 'constraint',
      description: 'Maximum phase-1 budget is $35,000.',
      sourceQuote: 'maximum phase-1 budget of $35,000.',
      sourceType: 'additional_context',
      epistemicStatus: 'explicit',
      confidence: 'high',
    });

    const outcome = verifyExtractionEvidence(payload, sources);

    assert.equal(outcome.valid, true);
    assert.equal(outcome.confirmedRequirements.length, 1);
    assert.equal(outcome.confirmedRequirements[0].sourceType, 'additional_context');
  });

  it('4. rejects fabricated quotations and never silently corrects near-match quotations', () => {
    const sources = createBaseSources();
    const payload = createEmptyResult();

    // Near-match / altered wording ("Word" instead of "PDF", altered casing)
    payload.functionalRequirements.push({
      id: 'FR-FAB-01',
      category: 'functional_requirement',
      description: 'Clients can upload Word compliance documents.',
      sourceQuote: 'Clients must be able to upload Word compliance documents',
      sourceType: 'original_request',
      epistemicStatus: 'explicit',
      confidence: 'high',
    });

    const outcome = verifyExtractionEvidence(payload, sources);

    assert.equal(outcome.valid, false);
    assert.equal(outcome.result, null);
    assert.ok(
      outcome.errors.some(
        (err) => err.code === 'QUOTE_NOT_FOUND_IN_SOURCE' && err.itemId === 'FR-FAB-01'
      )
    );
    // Original quote on input payload must remain unaltered
    assert.equal(
      payload.functionalRequirements[0].sourceQuote,
      'Clients must be able to upload Word compliance documents'
    );
  });

  it('5. rejects explicit items missing a supporting quotation', () => {
    const sources = createBaseSources();
    const payload = createEmptyResult();

    payload.deliverables.push({
      id: 'DEL-01',
      category: 'deliverable',
      description: 'Deliver a client web portal.',
      sourceQuote: null,
      sourceType: null,
      epistemicStatus: 'explicit',
      confidence: 'high',
    });

    const outcome = verifyExtractionEvidence(payload, sources);

    assert.equal(outcome.valid, false);
    assert.ok(
      outcome.errors.some(
        (err) => err.code === 'MISSING_EXPLICIT_QUOTATION' && err.itemId === 'DEL-01'
      )
    );
  });

  it('6. rejects quotations declared with the wrong sourceType (keeps originalRequest and additionalContext separate)', () => {
    const sources = createBaseSources();
    const payload = createEmptyResult();

    // Budget quote only exists in additionalContext, NOT originalRequest
    payload.constraints.push({
      id: 'CON-WRONG-SRC',
      category: 'constraint',
      description: 'Target launch is Q2 2026.',
      sourceQuote: 'Target launch is Q2 2026',
      sourceType: 'original_request',
      epistemicStatus: 'explicit',
      confidence: 'high',
    });

    const outcome = verifyExtractionEvidence(payload, sources);

    assert.equal(outcome.valid, false);
    assert.ok(
      outcome.errors.some(
        (err) =>
          err.code === 'QUOTE_IN_WRONG_SOURCE' && err.itemId === 'CON-WRONG-SRC'
      )
    );
  });

  it('7. accepts a valid missing-information item with null sourceQuote and sourceType', () => {
    const sources = createBaseSources();
    const payload = createEmptyResult();

    payload.missingInformation.push({
      id: 'GAP-01',
      category: 'missing_information',
      description: 'Maximum allowed PDF file size and retention period are unspecified.',
      sourceQuote: null,
      sourceType: null,
      epistemicStatus: 'inferred',
      confidence: 'high',
    });

    const outcome = verifyExtractionEvidence(payload, sources);

    assert.equal(outcome.valid, true);
    assert.equal(outcome.confirmedRequirements.length, 0);
    assert.equal(outcome.inferredSuggestions.length, 1);
    assert.equal(outcome.inferredSuggestions[0].category, 'missing_information');
  });

  it('8. rejects malformed extraction results and category mismatches between array and item', () => {
    const sources = createBaseSources();

    const malformedWithWrongCategory = {
      ...createEmptyResult(),
      functionalRequirements: [
        {
          id: 'BAD-01',
          category: 'constraint', // Mismatched category inside functionalRequirements
          description: 'Mismatched item category.',
          sourceQuote: 'Delivery includes a web portal.',
          sourceType: 'original_request',
          epistemicStatus: 'explicit',
          confidence: 'high',
        },
      ],
    };

    const schemaParse = structuredExtractionResultSchema.safeParse(
      malformedWithWrongCategory
    );
    assert.equal(schemaParse.success, false);

    const outcome = verifyExtractionEvidence(malformedWithWrongCategory, sources);
    assert.equal(outcome.valid, false);
    assert.ok(outcome.errors.some((err) => err.code === 'INVALID_SCHEMA'));
  });

  it('9. preserves the original client request and additional context completely unchanged', () => {
    const originalText =
      '  Clients must be able to upload PDF compliance documents.\nLine two verbatim.  ';
    const contextText = '  Budget cap: $35,000.  ';
    const sources: ExtractionSources = Object.freeze({
      originalRequest: originalText,
      additionalContext: contextText,
    });

    const payload = createEmptyResult();
    payload.functionalRequirements.push({
      id: 'FR-PRESERVE',
      category: 'functional_requirement',
      description: 'Upload PDF compliance documents.',
      sourceQuote: 'Clients must be able to upload PDF compliance documents.',
      sourceType: 'original_request',
      epistemicStatus: 'explicit',
      confidence: 'high',
    });

    const outcome = verifyExtractionEvidence(payload, sources);

    assert.equal(outcome.valid, true);
    assert.equal(sources.originalRequest, originalText);
    assert.equal(sources.additionalContext, contextText);
  });
});
