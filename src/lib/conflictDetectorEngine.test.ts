import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { detectProjectConflicts } from './conflictDetectorEngine.ts';
import type { StructuredExtractionResult } from '../types/request.ts';

function createDummyExtraction(): StructuredExtractionResult {
  return {
    requestId: 'BR-CONF-01',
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

describe('Phase 4.3 — Conflict Detector Engine & Contradiction Analysis', () => {
  it('1. detects timeline and budget conflicts when contradictory figures are present', () => {
    const extraction = createDummyExtraction();
    const summary = detectProjectConflicts(
      extraction,
      'Project launch must happen in Q1 2026 with a budget of $20,000.',
      'We require final delivery by Q4 2026 with an extended budget of $100,000.'
    );

    assert.ok(summary.totalConflicts >= 2);
    const timelineConflict = summary.conflicts.find((c) => c.category === 'timeline');
    const budgetConflict = summary.conflicts.find((c) => c.category === 'budget');

    assert.ok(timelineConflict);
    assert.equal(timelineConflict.severity, 'critical');
    assert.ok(timelineConflict.firstStatement.length > 0);
    assert.ok(timelineConflict.secondStatement.length > 0);

    assert.ok(budgetConflict);
    assert.equal(budgetConflict.severity, 'critical');
  });

  it('2. detects scope and technical conflicts when contradictory rules are present', () => {
    const extraction = createDummyExtraction();
    const summary = detectProjectConflicts(
      extraction,
      'The portal must include offline mode synchronization. We are building the backend in Python.',
      'Offline mode synchronization is out of scope for v1. We require a Node.js backend.'
    );

    const scopeConflict = summary.conflicts.find((c) => c.category === 'scope');
    const techConflict = summary.conflicts.find((c) => c.category === 'technical');

    assert.ok(scopeConflict);
    assert.equal(scopeConflict.severity, 'high');

    assert.ok(techConflict);
    assert.equal(techConflict.severity, 'medium');
  });

  it('3. returns zero conflicts for clean, consistent briefs', () => {
    const extraction = createDummyExtraction();
    const summary = detectProjectConflicts(
      extraction,
      'We need a clean inventory portal launched in Q3 2026 using React and Node.js.',
      'Maximum budget is $35,000. All deliverables must be delivered as a GitHub repository.'
    );

    assert.equal(summary.totalConflicts, 0);
    assert.equal(summary.conflicts.length, 0);
  });

  it('4. preserves original source statements verbatim without modification', () => {
    const originalText = 'Launch is in Q1 2026.';
    const contextText = 'Launch is in Q3 2026.';
    const extraction = createDummyExtraction();

    const summary = detectProjectConflicts(extraction, originalText, contextText);
    const timelineConflict = summary.conflicts.find((c) => c.category === 'timeline');

    assert.ok(timelineConflict);
    assert.ok(timelineConflict.firstStatement.includes('Q1 2026'));
    assert.ok(timelineConflict.secondStatement.includes('Q3 2026'));
  });
});
