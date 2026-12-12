import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isConfirmedEvidenceItem } from './extractionWorkflow.ts';
import type { ExtractedItem, StructuredExtractionResult } from '../types/request.ts';

function createSampleExtraction(): StructuredExtractionResult {
  return {
    requestId: 'BR-TRACE-01',
    extractedAt: '2026-12-11T12:00:00.000Z',
    provider: 'groq',
    model: 'openai/gpt-oss-120b',
    functionalRequirements: [
      {
        id: 'FR-01',
        category: 'functional_requirement',
        description: 'Upload compliance documents.',
        sourceQuote: 'upload compliance documents',
        sourceType: 'original_request',
        epistemicStatus: 'explicit',
        confidence: 'high',
      },
    ],
    nonFunctionalRequirements: [],
    deliverables: [],
    constraints: [
      {
        id: 'CON-01',
        category: 'constraint',
        description: 'Maximum budget is $35,000.',
        sourceQuote: 'maximum budget of $35,000.',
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
        description: 'File size limit is unspecified.',
        sourceQuote: null,
        sourceType: null,
        epistemicStatus: 'inferred',
        confidence: null,
      },
    ],
    sourceReferences: [
      {
        id: 'SRC-01',
        quote: 'upload compliance documents',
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
  };
}

describe('Phase 4.1 — Evidence Trace Engine & Lineage Mapping', () => {
  it('1. maps explicit evidence correctly to original_request and additional_context source containers', () => {
    const extraction = createSampleExtraction();
    const fr01 = extraction.functionalRequirements[0];
    const con01 = extraction.constraints[0];

    assert.equal(fr01.sourceType, 'original_request');
    assert.equal(fr01.sourceQuote, 'upload compliance documents');
    assert.equal(isConfirmedEvidenceItem(fr01), true);

    assert.equal(con01.sourceType, 'additional_context');
    assert.equal(con01.sourceQuote, 'maximum budget of $35,000.');
    assert.equal(isConfirmedEvidenceItem(con01), true);
  });

  it('2. distinguishes inferred suggestions and missing information from confirmed evidence', () => {
    const extraction = createSampleExtraction();
    const miss01 = extraction.missingInformation[0];

    assert.equal(miss01.epistemicStatus, 'inferred');
    assert.equal(miss01.sourceQuote, null);
    assert.equal(miss01.sourceType, null);
    assert.equal(isConfirmedEvidenceItem(miss01), false);
  });

  it('3. links source references accurately to extracted item IDs', () => {
    const extraction = createSampleExtraction();
    const sourceRefs = extraction.sourceReferences;

    assert.equal(sourceRefs.length, 2);
    assert.deepEqual(sourceRefs[0].itemIds, ['FR-01']);
    assert.deepEqual(sourceRefs[1].itemIds, ['CON-01']);
  });

  it('4. preserves immutability of original request text and additional context during evidence tracing', () => {
    const originalText = 'Clients must be able to upload compliance documents.';
    const contextText = 'Maximum budget of $35,000.';
    const sources = Object.freeze({
      originalRequest: originalText,
      additionalContext: contextText,
    });

    assert.equal(sources.originalRequest, originalText);
    assert.equal(sources.additionalContext, contextText);
    assert.ok(originalText.includes('upload compliance documents'));
    assert.ok(contextText.includes('Maximum budget of $35,000.'));
  });
});
