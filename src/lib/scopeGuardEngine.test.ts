import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { analyzeProjectScope } from './scopeGuardEngine.ts';
import type { StructuredExtractionResult } from '../types/request.ts';

function createDummyExtraction(): StructuredExtractionResult {
  return {
    requestId: 'BR-SCOPE-01',
    extractedAt: '2026-12-11T12:00:00.000Z',
    provider: 'groq',
    model: 'openai/gpt-oss-120b',
    functionalRequirements: [],
    nonFunctionalRequirements: [],
    deliverables: [],
    constraints: [],
    ambiguousStatements: [],
    missingInformation: [],
    sourceReferences: [],
  };
}

describe('Phase 4.4 — Scope Guard Engine & Boundary Enforcement', () => {
  it('1. identifies explicitly included features from confirmed extraction evidence', () => {
    const extraction = createDummyExtraction();
    extraction.deliverables.push({
      id: 'DEL-01',
      category: 'deliverable',
      description: 'Web portal for dispatchers.',
      sourceQuote: 'Web portal for dispatchers',
      sourceType: 'original_request',
      epistemicStatus: 'explicit',
      confidence: 'high',
    });

    const summary = analyzeProjectScope(
      extraction,
      'Web portal for dispatchers must be delivered.',
      ''
    );

    assert.ok(summary.inScopeCount >= 1);
    const inScopeItem = summary.items.find((i) => i.classification === 'in_scope');
    assert.ok(inScopeItem);
    assert.equal(inScopeItem.sourceQuote, 'Web portal for dispatchers');
    assert.equal(inScopeItem.sourceType, 'original_request');
  });

  it('2. identifies explicitly excluded features and flags them as out_of_scope', () => {
    const extraction = createDummyExtraction();
    const originalText = 'Mobile app support is out of scope for v1.';
    const contextText = 'Payment gateway integration is deferred to Phase 2.';

    const summary = analyzeProjectScope(extraction, originalText, contextText);

    assert.ok(summary.outOfScopeCount >= 2);
    const outItems = summary.items.filter((i) => i.classification === 'out_of_scope');
    assert.ok(outItems.some((i) => i.sourceQuote?.includes('out of scope')));
    assert.ok(outItems.some((i) => i.sourceQuote?.includes('deferred to Phase 2')));
  });

  it('3. detects scope creep risks from open-ended and aspirational phrases', () => {
    const extraction = createDummyExtraction();
    const originalText = 'It would be nice to have AI recommendations, and we want to scale to millions of users etc.';

    const summary = analyzeProjectScope(extraction, originalText, '');

    assert.ok(summary.scopeCreepRiskCount >= 1);
    const riskItem = summary.items.find((i) => i.classification === 'scope_creep_risk');
    assert.ok(riskItem);
    assert.equal(riskItem.severity, 'high');
  });

  it('4. distinguishes ambiguous statements and missing information as needs_clarification', () => {
    const extraction = createDummyExtraction();
    extraction.ambiguousStatements.push({
      id: 'AMB-01',
      category: 'ambiguous_statement',
      description: 'System should be fast and flexible.',
      sourceQuote: 'fast and flexible',
      sourceType: 'original_request',
      epistemicStatus: 'explicit',
      confidence: 'medium',
    });
    extraction.missingInformation.push({
      id: 'MISS-01',
      category: 'missing_information',
      description: 'SLA uptime target is unspecified.',
      sourceQuote: null,
      sourceType: null,
      epistemicStatus: 'inferred',
      confidence: null,
    });

    const summary = analyzeProjectScope(
      extraction,
      'The portal must be fast and flexible.',
      ''
    );

    assert.ok(summary.needsClarificationCount >= 2);
    const uncertainItems = summary.items.filter((i) => i.classification === 'needs_clarification');
    assert.ok(uncertainItems.some((i) => i.id.includes('AMB-01')));
    assert.ok(uncertainItems.some((i) => i.id.includes('MISS-01')));
  });

  it('5. returns 0 items for empty briefs without throwing', () => {
    const extraction = createDummyExtraction();
    const summary = analyzeProjectScope(extraction, '   ', '');

    assert.equal(summary.totalItems, 0);
    assert.equal(summary.inScopeCount, 0);
    assert.equal(summary.outOfScopeCount, 0);
  });

  it('6. preserves originalRequest and additionalContext immutability', () => {
    const originalText = 'Clients need a CSV export tool.';
    const contextText = 'Launch is in Q4.';
    const sources = Object.freeze({
      originalRequest: originalText,
      additionalContext: contextText,
    });

    const extraction = createDummyExtraction();
    const summary = analyzeProjectScope(extraction, sources.originalRequest, sources.additionalContext);

    assert.ok(summary);
    assert.equal(sources.originalRequest, originalText);
    assert.equal(sources.additionalContext, contextText);
  });

  it('7. never treats inferred suggestions as confirmed scope commitments', () => {
    const extraction = createDummyExtraction();
    // Confirmed deliverable
    extraction.deliverables.push({
      id: 'DEL-CONFIRMED',
      category: 'deliverable',
      description: 'Web dashboard.',
      sourceQuote: 'Web dashboard',
      sourceType: 'original_request',
      epistemicStatus: 'explicit',
      confidence: 'high',
    });
    // Inferred suggestion - NOT confirmed by client
    extraction.functionalRequirements.push({
      id: 'FR-INFERRED',
      category: 'functional_requirement',
      description: 'AI recommendation engine.',
      sourceQuote: null,
      sourceType: null,
      epistemicStatus: 'inferred',
      confidence: null,
    });

    const summary = analyzeProjectScope(extraction, 'We need a Web dashboard.', '');

    const inScopeItemIds = summary.items
      .filter((i) => i.classification === 'in_scope')
      .map((i) => i.id);
    assert.ok(inScopeItemIds.some((id) => id.includes('DEL-CONFIRMED')));
    // Inferred item must NEVER be in inScopeItemIds
    assert.ok(!inScopeItemIds.some((id) => id.includes('FR-INFERRED')));

    const unconfirmedItem = summary.items.find((i) => i.id.includes('FR-INFERRED'));
    assert.ok(unconfirmedItem);
    assert.equal(unconfirmedItem.classification, 'needs_clarification');
  });

  it('8. verifies verbatim source quotations and maps additional_context sources accurately', () => {
    const extraction = createDummyExtraction();
    const originalText = 'Build the core dispatch calendar.';
    const contextText = 'Automated billing is out of scope for initial release.';

    const summary = analyzeProjectScope(extraction, originalText, contextText);

    const outOfScopeItem = summary.items.find((i) => i.classification === 'out_of_scope');
    assert.ok(outOfScopeItem);
    assert.equal(outOfScopeItem.sourceType, 'additional_context');
    assert.ok(outOfScopeItem.sourceQuote?.includes('out of scope'));
    // Quotation exists verbatim in contextText
    assert.ok(contextText.includes(outOfScopeItem.sourceQuote!));
  });

  it('9. detects third-party dependencies and external integrations without falsely classifying as scope creep', () => {
    const extraction = createDummyExtraction();
    const originalText = 'System must integrate with Stripe for credit card payments.';

    const summary = analyzeProjectScope(extraction, originalText, '');

    const depItem = summary.items.find((i) => i.id.startsWith('SCOPE-DEP-'));
    assert.ok(depItem);
    assert.equal(depItem.classification, 'needs_clarification');
    assert.ok(depItem.description.includes('Stripe'));
    assert.equal(summary.scopeCreepRiskCount, 0);
  });

  it('10. prevents false positives on standard functional scope statements', () => {
    const extraction = createDummyExtraction();
    const normalText = 'Users can create tasks and update statuses directly in the app.';

    const summary = analyzeProjectScope(extraction, normalText, '');

    // Standard requirement should not trigger exclusions, creep, or dependency alarms
    assert.equal(summary.outOfScopeCount, 0);
    assert.equal(summary.scopeCreepRiskCount, 0);
  });
});
