import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { analyzeProjectGaps } from './gapRadarEngine.ts';
import type { StructuredExtractionResult } from '../types/request.ts';

function createDummyExtraction(): StructuredExtractionResult {
  return {
    requestId: 'BR-RADAR-01',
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

describe('Phase 4.2 — Gap Radar Engine & Severity Classification', () => {
  it('1. detects missing deadlines and budget as critical gaps when absent from brief', () => {
    const extraction = createDummyExtraction();
    const summary = analyzeProjectGaps(
      extraction,
      'We need a simple web portal for customer management.',
      'No extra context provided.'
    );

    assert.ok(summary.totalGaps >= 2);
    assert.ok(summary.criticalCount >= 2);

    const deadlineGap = summary.gaps.find((g) => g.category === 'deadline');
    const budgetGap = summary.gaps.find((g) => g.category === 'budget');

    assert.ok(deadlineGap);
    assert.equal(deadlineGap.severity, 'critical');
    assert.ok(deadlineGap.impactRationale.length > 0);
    assert.ok(deadlineGap.clarificationQuestions.length > 0);

    assert.ok(budgetGap);
    assert.equal(budgetGap.severity, 'critical');
  });

  it('2. does not flag deadline or budget gaps when explicitly present in brief or context', () => {
    const extraction = createDummyExtraction();
    const summary = analyzeProjectGaps(
      extraction,
      'We need an online store launched by Q3 2026 with a $40,000 budget using React and Node.js.',
      'Deliverable is a GitHub repository with acceptance testing.'
    );

    const deadlineGap = summary.gaps.find((g) => g.category === 'deadline');
    const budgetGap = summary.gaps.find((g) => g.category === 'budget');
    const technicalGap = summary.gaps.find((g) => g.category === 'technical');

    assert.equal(deadlineGap, undefined);
    assert.equal(budgetGap, undefined);
    assert.equal(technicalGap, undefined);
  });

  it('3. classifies gap severities accurately across categories (critical, high, medium)', () => {
    const extraction = createDummyExtraction();
    const summary = analyzeProjectGaps(
      extraction,
      'Just build a portal.',
      ''
    );

    assert.ok(summary.criticalCount >= 2);
    assert.ok(summary.highCount >= 2); // technical, deliverable
    assert.ok(summary.mediumCount >= 2); // acceptance criteria, scope constraints
  });

  it('4. incorporates Phase 3 extracted missingInformation gaps smoothly', () => {
    const extraction = createDummyExtraction();
    extraction.missingInformation.push({
      id: 'MISS-99',
      category: 'missing_information',
      description: 'Specific SSO provider protocol is not mentioned.',
      sourceQuote: null,
      sourceType: null,
      epistemicStatus: 'inferred',
      confidence: 'medium',
    });

    const summary = analyzeProjectGaps(
      extraction,
      'We need an enterprise portal launched in Q2 2026 with a $50k budget.',
      ''
    );

    const extractedGap = summary.gaps.find((g) => g.id.includes('MISS-99'));
    assert.ok(extractedGap);
    assert.equal(extractedGap.category, 'general');
    assert.ok(extractedGap.description.includes('Specific SSO provider protocol'));
  });
});
