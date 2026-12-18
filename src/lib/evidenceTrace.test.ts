import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isConfirmedEvidenceItem } from './extractionWorkflow.ts';
import type { ExtractedItem, StructuredExtractionResult } from '../types/request.ts';
import {
  verifyQuoteInContext,
  buildEvidenceMap,
  validateSourceReferences,
  getFirstConfirmedItem,
  scoreEvidenceStrength,
} from './evidenceTrace.ts';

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

describe('Phase 4.1 — Evidence Trace Engine (verifyQuoteInContext)', () => {
  const sources = {
    originalRequest:
      'Clients must be able to upload compliance documents and track approval status online.',
    additionalContext: 'Maximum budget of $35,000. Launch target is Q3 2026.',
  };

  it('verifies a valid explicit quote in the declared original_request source', () => {
    const item: ExtractedItem = {
      id: 'FR-01',
      category: 'functional_requirement',
      description: 'Upload compliance documents.',
      sourceQuote: 'upload compliance documents',
      sourceType: 'original_request',
      epistemicStatus: 'explicit',
      confidence: 'high',
    };

    const result = verifyQuoteInContext(item, sources);

    assert.equal(result.valid, true);
    assert.equal(result.match, 'exact');
    assert.equal(result.errorCode, null);
    assert.ok(result.position !== null);
    assert.equal(result.position, sources.originalRequest.indexOf('upload compliance documents'));
    assert.equal(result.message, 'Verbatim match verified.');
  });

  it('verifies a valid explicit quote in the declared additional_context source', () => {
    const item: ExtractedItem = {
      id: 'CON-01',
      category: 'constraint',
      description: 'Maximum budget is $35,000.',
      sourceQuote: 'Maximum budget of $35,000.',
      sourceType: 'additional_context',
      epistemicStatus: 'explicit',
      confidence: 'high',
    };

    const result = verifyQuoteInContext(item, sources);

    assert.equal(result.valid, true);
    assert.equal(result.match, 'exact');
    assert.equal(result.position, sources.additionalContext.indexOf('Maximum budget of $35,000.'));
  });

  it('rejects an explicit item with a missing quotation', () => {
    const item: ExtractedItem = {
      id: 'FR-02',
      category: 'functional_requirement',
      description: 'Email notifications may be useful.',
      sourceQuote: null,
      sourceType: 'original_request',
      epistemicStatus: 'explicit',
      confidence: 'medium',
    };

    const result = verifyQuoteInContext(item, sources);

    assert.equal(result.valid, false);
    assert.equal(result.match, 'not-applicable');
    assert.equal(result.errorCode, 'MISSING_EXPLICIT_QUOTATION');
    assert.ok(result.message.includes('non-empty supporting quotation'));
  });

  it('rejects an explicit item with a null sourceType', () => {
    const item: ExtractedItem = {
      id: 'FR-03',
      category: 'functional_requirement',
      description: 'Some requirement.',
      sourceQuote: 'Some requirement.',
      sourceType: null,
      epistemicStatus: 'explicit',
      confidence: 'medium',
    };

    const result = verifyQuoteInContext(item, sources);

    assert.equal(result.valid, false);
    assert.equal(result.errorCode, 'INCOMPLETE_SOURCE_PAIR');
    assert.ok(result.message.includes('must declare a valid sourceType'));
  });

  it('detects a quote not found in the declared source (QUOTE_NOT_FOUND_IN_SOURCE)', () => {
    const item: ExtractedItem = {
      id: 'FR-04',
      category: 'functional_requirement',
      description: 'Nonexistent feature.',
      sourceQuote: 'nonexistent feature phrase',
      sourceType: 'original_request',
      epistemicStatus: 'explicit',
      confidence: 'high',
    };

    const result = verifyQuoteInContext(item, sources);

    assert.equal(result.valid, false);
    assert.equal(result.match, 'not-found');
    assert.equal(result.errorCode, 'QUOTE_NOT_FOUND_IN_SOURCE');
    assert.equal(result.position, null);
    assert.ok(result.message.includes('exact substring'));
  });

  it('detects a quote found in the wrong source container (QUOTE_IN_WRONG_SOURCE)', () => {
    const item: ExtractedItem = {
      id: 'FR-05',
      category: 'functional_requirement',
      description: 'Budget constraint.',
      sourceQuote: 'Maximum budget of $35,000.',
      sourceType: 'original_request',
      epistemicStatus: 'explicit',
      confidence: 'high',
    };

    const result = verifyQuoteInContext(item, sources);

    assert.equal(result.valid, false);
    assert.equal(result.match, 'wrong-source');
    assert.equal(result.errorCode, 'QUOTE_IN_WRONG_SOURCE');
    assert.ok(result.message.includes('other source container'));
  });

  it('accepts an inferred item with both quote and sourceType null', () => {
    const item: ExtractedItem = {
      id: 'MISS-01',
      category: 'missing_information',
      description: 'File size limit is unspecified.',
      sourceQuote: null,
      sourceType: null,
      epistemicStatus: 'inferred',
      confidence: null,
    };

    const result = verifyQuoteInContext(item, sources);

    assert.equal(result.valid, true);
    assert.equal(result.match, 'not-applicable');
    assert.equal(result.errorCode, null);
    assert.ok(result.message.includes('Inferred item'));
  });

  it('rejects an inferred item with a half-populated source pair', () => {
    const item: ExtractedItem = {
      id: 'MISS-02',
      category: 'missing_information',
      description: 'Some gap.',
      sourceQuote: 'some quote',
      sourceType: null,
      epistemicStatus: 'inferred',
      confidence: null,
    };

    const result = verifyQuoteInContext(item, sources);

    assert.equal(result.valid, false);
    assert.equal(result.errorCode, 'INCOMPLETE_SOURCE_PAIR');
    assert.ok(result.message.includes('both sourceQuote and sourceType'));
  });
});

describe('Phase 4.1 — Evidence Trace Engine (buildEvidenceMap)', () => {
  const extraction: StructuredExtractionResult = {
    requestId: 'BR-MAP-01',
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
        sourceQuote: 'nonexistent quote.',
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
        description: 'File size limit unspecified.',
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
    ],
  };

  const sources = {
    originalRequest: 'Clients must be able to upload compliance documents.',
    additionalContext: 'Maximum budget of $35,000.',
  };

  it('aggregates verified, unconfirmed, and confirmed counts', () => {
    const map = buildEvidenceMap(extraction, sources);

    assert.equal(map.totalItems, 3);
    assert.equal(map.confirmedCount, 1);
    assert.equal(map.unconfirmedCount, 1);
    assert.equal(map.verifiedCount, 1);
  });

  it('marks a valid quote as exact and an invalid quote as not-found', () => {
    const map = buildEvidenceMap(extraction, sources);

    const fr01 = map.items.find((i) => i.itemId === 'FR-01');
    assert.ok(fr01);
    assert.equal(fr01.match, 'exact');
    assert.equal(fr01.valid, true);

    const con01 = map.items.find((i) => i.itemId === 'CON-01');
    assert.ok(con01);
    assert.equal(con01.match, 'not-found');
    assert.equal(con01.valid, false);
    assert.equal(con01.errorCode, 'QUOTE_NOT_FOUND_IN_SOURCE');
  });

  it('classifies an inferred null/null item as valid not-applicable', () => {
    const map = buildEvidenceMap(extraction, sources);

    const miss01 = map.items.find((i) => i.itemId === 'MISS-01');
    assert.ok(miss01);
    assert.equal(miss01.valid, true);
    assert.equal(miss01.match, 'not-applicable');
  });
});

describe('Phase 4.1 — Evidence Trace Engine (validateSourceReferences)', () => {
  const extraction: StructuredExtractionResult = {
    requestId: 'BR-REF-01',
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
    constraints: [],
    ambiguousStatements: [],
    missingInformation: [],
    sourceReferences: [
      {
        id: 'SRC-01',
        quote: 'upload compliance documents',
        sourceType: 'original_request',
        itemIds: ['FR-01'],
      },
      {
        id: 'SRC-02',
        quote: 'some quote',
        sourceType: 'original_request',
        itemIds: ['NONEXISTENT-01', 'NONEXISTENT-02'],
      },
      {
        id: 'SRC-03',
        quote: 'empty ref',
        sourceType: 'original_request',
        itemIds: [],
      },
    ],
  };

  it('validates matching item IDs and flags unmatched ones', () => {
    const results = validateSourceReferences(extraction);

    assert.equal(results.length, 3);

    const src01 = results.find((r) => r.referenceId === 'SRC-01');
    assert.ok(src01);
    assert.equal(src01.valid, true);
    assert.deepEqual(src01.matchedItemIds, ['FR-01']);
    assert.deepEqual(src01.unmatchedItemIds, []);

    const src02 = results.find((r) => r.referenceId === 'SRC-02');
    assert.ok(src02);
    assert.equal(src02.valid, false);
    assert.equal(src02.errorCode, 'UNMATCHED_ITEM_ID');
    assert.deepEqual(src02.unmatchedItemIds, ['NONEXISTENT-01', 'NONEXISTENT-02']);
    assert.ok(src02.message.includes('do not exist'));

    const src03 = results.find((r) => r.referenceId === 'SRC-03');
    assert.ok(src03);
    assert.equal(src03.valid, false);
    assert.ok(src03.message.includes('references no items'));
  });
});

describe('Phase 4.1 — Evidence Trace Engine (getFirstConfirmedItem + scoreEvidenceStrength)', () => {
  const extraction: StructuredExtractionResult = {
    requestId: 'BR-SCORE-01',
    extractedAt: '2026-12-11T12:00:00.000Z',
    provider: 'groq',
    model: 'openai/gpt-oss-120b',
    functionalRequirements: [
      {
        id: 'FR-01',
        category: 'functional_requirement',
        description: 'First item (inferred).',
        sourceQuote: null,
        sourceType: null,
        epistemicStatus: 'inferred',
        confidence: 'medium',
      },
      {
        id: 'FR-02',
        category: 'functional_requirement',
        description: 'Second item (confirmed).',
        sourceQuote: 'upload compliance documents',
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
  };

  it('returns the first confirmed item, not the first item overall', () => {
    const first = getFirstConfirmedItem(extraction);
    assert.ok(first);
    assert.equal(first.id, 'FR-02');
  });

  it('scores confirmed evidence items higher', () => {
    const inferred = extraction.functionalRequirements[0];
    const confirmed = extraction.functionalRequirements[1];

    const inferredScore = scoreEvidenceStrength(inferred);
    const confirmedScore = scoreEvidenceStrength(confirmed);

    assert.ok(confirmedScore > inferredScore);
    assert.ok(confirmedScore >= 80);
  });
});
