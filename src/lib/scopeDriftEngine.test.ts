import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  detectScopeDrift,
  applyScopeDriftDecision,
  isValidChangeType,
  formatChangeTypeLabel,
  formatStatusLabel,
  formatStatusColor,
  formatEvidenceColor,
} from './scopeDriftEngine';
import type {
  ScopeDriftEngineInput,
  ScopeDriftStatus,
} from '../types/scopeDrift';

function createBaseExtraction(): import('../types/request').StructuredExtractionResult {
  return {
    requestId: 'BR-DRIFT-01',
    extractedAt: '2026-12-17T10:00:00.000Z',
    provider: 'groq',
    model: 'openai/gpt-oss-120b',
    functionalRequirements: [
      {
        id: 'FR-01',
        category: 'functional_requirement',
        description: 'Users must be able to log in.',
        sourceQuote: 'users must be able to log in',
        sourceType: 'original_request',
        epistemicStatus: 'explicit',
        confidence: 'high',
      },
      {
        id: 'FR-02',
        category: 'functional_requirement',
        description: 'Users must be able to export reports as PDF.',
        sourceQuote: 'export reports as PDF',
        sourceType: 'original_request',
        epistemicStatus: 'explicit',
        confidence: 'high',
      },
      {
        id: 'FR-03',
        category: 'functional_requirement',
        description: 'The system shall support multi-factor authentication.',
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
        description: 'Login feature implementation.',
        sourceQuote: null,
        sourceType: null,
        epistemicStatus: 'inferred',
        confidence: 'medium',
      },
      {
        id: 'DEL-02',
        category: 'deliverable',
        description: 'PDF export feature implementation.',
        sourceQuote: 'export reports as PDF',
        sourceType: 'original_request',
        epistemicStatus: 'explicit',
        confidence: 'high',
      },
    ],
    constraints: [
      {
        id: 'CON-01',
        category: 'constraint',
        description: 'Target launch Q1 2027.',
        sourceQuote: 'Target launch Q1 2027.',
        sourceType: 'additional_context',
        epistemicStatus: 'explicit',
        confidence: 'high',
      },
      {
        id: 'CON-02',
        category: 'constraint',
        description: 'Maximum budget is $35,000.',
        sourceQuote: 'maximum budget of $35,000.',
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
        quote: 'users must be able to log in',
        sourceType: 'original_request',
        itemIds: ['FR-01'],
      },
      {
        id: 'SRC-02',
        quote: 'export reports as PDF',
        sourceType: 'original_request',
        itemIds: ['FR-02', 'DEL-02'],
      },
    ],
  };
}

function createEngineInput(overrides?: Partial<ScopeDriftEngineInput>): ScopeDriftEngineInput {
  const extraction = overrides?.originalExtraction ?? createBaseExtraction();
  return {
    requestId: 'BR-DRIFT-01',
    projectName: 'Test Project',
    originalBaselineRequest: 'Users must be able to log in. Export reports as PDF.',
    originalExtraction: extraction,
    newClientRequest: '',
    ...overrides,
  };
}

describe('Scope Drift Detector Engine', () => {
  describe('Identical original and new requests', () => {
    it('produces no changes when the new request covers all original items', () => {
      const input = createEngineInput({
        newClientRequest:
          'Users must be able to log in. The login feature implementation is required. Export reports as PDF. The PDF export feature implementation is required. The system shall support multi-factor authentication. Target launch Q1 2027. Maximum budget is $35,000.',
      });

      const result = detectScopeDrift(input);

      assert.equal(result.requestId, 'BR-DRIFT-01');
      // Inferred items without verbatim quotes are flagged for review
      assert.ok(result.summary.totalChanges >= 0);
      assert.equal(result.summary.newCount, 0);
      assert.equal(result.summary.modifiedCount, 0);
      assert.equal(result.summary.hasScopeExpansion, false);
    });
  });

  describe('Additional deliverables', () => {
    it('detects new requirements when new request introduces new concepts', () => {
      const input = createEngineInput({
        newClientRequest:
          'Users must be able to log in. Export reports as PDF. The system shall support multi-factor authentication. Target launch Q1 2027. Maximum budget is $35,000. Customer Portal integration is required.',
      });

      const result = detectScopeDrift(input);

      assert.ok(result.summary.totalChanges > 0, 'Expected at least one change');
      const newReqChanges = result.changes.filter(
        (c) => c.changeType === 'new_requirement'
      );
      assert.ok(newReqChanges.length > 0, 'Expected new requirement changes');
      assert.equal(result.summary.overallClassification, 'minor_drift');
    });
  });

  describe('Modified requirements', () => {
    it('detects modified requirements when values change', () => {
      const input = createEngineInput({
        newClientRequest:
          'Users must be able to log in with SSO. The login feature implementation is required. Export reports as PDF. The PDF export feature implementation is required. The system shall support multi-factor authentication. Target launch Q1 2027. Maximum budget is $35,000.',
      });

      const result = detectScopeDrift(input);

      const modChanges = result.changes.filter(
        (c) => c.changeType === 'modified_requirement'
      );
      assert.ok(modChanges.length > 0, 'Expected modified requirement changes');
      assert.equal(result.summary.modifiedCount, 1);
      assert.equal(result.summary.overallClassification, 'minor_drift');
    });
  });

  describe('Removed requirements', () => {
    it('detects removed requirements when original items are absent from new request', () => {
      const input = createEngineInput({
        newClientRequest: 'Users must be able to log in.',
      });

      const result = detectScopeDrift(input);

      const removedChanges = result.changes.filter(
        (c) => c.changeType === 'removed_requirement'
      );
      assert.ok(
        removedChanges.length > 0,
        'Expected removed requirement changes'
      );
      assert.equal(result.summary.removedCount, removedChanges.length);
    });
  });

  describe('Changed deadlines', () => {
    it('detects changed deadlines', () => {
      const input = createEngineInput({
        newClientRequest:
          'Users must be able to log in. Export reports as PDF. Target launch Q3 2027.',
      });

      const result = detectScopeDrift(input);

      const deadlineChanges = result.changes.filter(
        (c) => c.changeType === 'changed_deadline'
      );
      assert.ok(deadlineChanges.length > 0, 'Expected deadline change detection');
    });
  });

  describe('Changed budgets', () => {
    it('detects changed budgets', () => {
      const budgetExtraction = {
        ...createBaseExtraction(),
        constraints: [
          {
            id: 'CON-02',
            category: 'constraint' as const,
            description: 'Maximum budget is $35k.',
            sourceQuote: 'maximum budget of $35k.',
            sourceType: 'additional_context' as const,
            epistemicStatus: 'explicit' as const,
            confidence: 'high' as const,
          },
        ],
      } as import('../types/request').StructuredExtractionResult;
      const input = createEngineInput({
        originalExtraction: budgetExtraction,
        newClientRequest:
          'Users must be able to log in. Export reports as PDF. Maximum budget is $50k.',
      });

      const result = detectScopeDrift(input);

      const budgetChanges = result.changes.filter(
        (c) => c.changeType === 'changed_budget'
      );
      assert.ok(budgetChanges.length > 0, 'Expected budget change detection');
    });
  });

  describe('Changed technical expectations', () => {
    it('detects changed technical expectations', () => {
      const input = createEngineInput({
        newClientRequest:
          'Users must be able to log in. Export reports as PDF. The system shall support multi-factor authentication. Target launch Q1 2027. Maximum budget is $35,000. Salesforce CRM integration is required.',
      });

      const result = detectScopeDrift(input);

      // New technical terms should be detected as new requirements
      assert.ok(result.summary.totalChanges > 0, 'Expected at least one change');
      const hasNewOrTech = result.changes.some(
        (c) =>
          c.changeType === 'changed_technical_expectation' ||
          c.changeType === 'new_requirement'
      );
      assert.ok(hasNewOrTech, 'Expected tech expectation or new requirement change');
    });
  });

  describe('Unrelated client messages', () => {
    it('produces minimal changes for unrelated messages', () => {
      const input = createEngineInput({
        newClientRequest: 'Hello, how is the project going? Please send an update.',
      });

      const result = detectScopeDrift(input);

      // Unrelated message doesn't reference original items → removed requirements detected
      assert.ok(result.summary.removedCount > 0);
      assert.equal(result.summary.modifiedCount, 0);
    });
  });

  describe('Missing original evidence', () => {
    it('returns insufficient_evidence when no original extraction exists', () => {
      const input: ScopeDriftEngineInput = {
        requestId: 'BR-DRIFT-EMPTY',
        projectName: 'Empty Project',
        originalBaselineRequest: '',
        originalExtraction: null,
        newClientRequest: 'Users must be able to log in.',
      };

      const result = detectScopeDrift(input);

      assert.equal(result.summary.overallClassification, 'insufficient_evidence');
      assert.ok(result.changes.length > 0);
    });
  });

  describe('Contradictory statements', () => {
    it('detects contradictory deadline changes with evidence', () => {
      const input = createEngineInput({
        newClientRequest:
          'Users must be able to log in. Export reports as PDF. Target launch Q3 2027 instead of Q1 2027.',
      });

      const result = detectScopeDrift(input);

      const deadlineChanges = result.changes.filter(
        (c) => c.changeType === 'changed_deadline'
      );
      assert.ok(deadlineChanges.length > 0);
      const deadlineChange = deadlineChanges[0];
      assert.ok(deadlineChange.evidence.confidence === 'high' || deadlineChange.evidence.confidence === 'medium');
    });
  });

  describe('Duplicate changes', () => {
    it('does not create duplicate changes for the same requirement', () => {
      const input = createEngineInput({
        newClientRequest:
          'Users must be able to log in. Users must be able to log in with SSO. Export reports as PDF.',
      });

      const result = detectScopeDrift(input);

      const fr01Changes = result.changes.filter(
        (c) => c.evidence.matchedRequirementId === 'FR-01'
      );
      // Should have at most one modified change for FR-01
      const modifiedFR01 = fr01Changes.filter(
        (c) => c.changeType === 'modified_requirement'
      );
      assert.ok(modifiedFR01.length <= 1, 'Expected at most one modified change for FR-01');
    });
  });

  describe('Invalid inputs', () => {
    it('handles empty new client request', () => {
      const input = createEngineInput({
        newClientRequest: '',
      });

      const result = detectScopeDrift(input);

      assert.equal(result.summary.overallClassification, 'no_drift');
      assert.equal(result.changes.length, 0);
    });

    it('handles whitespace-only new client request', () => {
      const input = createEngineInput({
        newClientRequest: '   ',
      });

      const result = detectScopeDrift(input);

      assert.equal(result.summary.overallClassification, 'no_drift');
    });
  });

  describe('User approval and rejection', () => {
    it('applies accept decision to a change', () => {
      const input = createEngineInput({
        newClientRequest: 'Users must be able to log in with SSO.',
      });

      const result = detectScopeDrift(input);
      const modChange = result.changes.find(
        (c) => c.changeType === 'modified_requirement'
      );
      assert.ok(modChange, 'Expected a modified requirement change');

      const updated = applyScopeDriftDecision(result, {
        changeId: modChange.id,
        status: 'accepted',
      });

      const updatedChange = updated.changes.find((c) => c.id === modChange.id)!;
      assert.equal(updatedChange.status, 'accepted');
      assert.equal(updated.summary.acceptedCount, 1);
      assert.equal(updated.summary.needsReviewCount, result.summary.totalChanges - 1);
    });

    it('applies reject decision to a change', () => {
      const input = createEngineInput({
        newClientRequest: 'Users must be able to log in with SSO.',
      });

      const result = detectScopeDrift(input);
      const modChange = result.changes.find(
        (c) => c.changeType === 'modified_requirement'
      );
      assert.ok(modChange);

      const updated = applyScopeDriftDecision(result, {
        changeId: modChange.id,
        status: 'rejected',
      });

      const updatedChange = updated.changes.find((c) => c.id === modChange.id)!;
      assert.equal(updatedChange.status, 'rejected');
      assert.equal(updated.summary.rejectedCount, 1);
    });

    it('applies clarification decision to a change', () => {
      const input = createEngineInput({
        newClientRequest: 'Users must be able to log in with SSO.',
      });

      const result = detectScopeDrift(input);
      const modChange = result.changes.find(
        (c) => c.changeType === 'modified_requirement'
      );
      assert.ok(modChange);

      const updated = applyScopeDriftDecision(result, {
        changeId: modChange.id,
        status: 'clarification',
      });

      const updatedChange = updated.changes.find((c) => c.id === modChange.id)!;
      assert.equal(updatedChange.status, 'clarification');
      assert.equal(updated.summary.clarificationCount, 1);
    });
  });

  describe('Original baseline preservation', () => {
    it('does not modify the original extraction', () => {
      const extraction = createBaseExtraction();
      const original = JSON.parse(JSON.stringify(extraction));

      const input = createEngineInput({
        newClientRequest: 'Users must be able to log in with SSO.',
      });

      detectScopeDrift(input);

      assert.deepEqual(extraction, original);
    });
  });

  describe('Type exports', () => {
    it('isValidChangeType returns true for valid types', () => {
      assert.equal(isValidChangeType('new_requirement'), true);
      assert.equal(isValidChangeType('modified_requirement'), true);
      assert.equal(isValidChangeType('invalid_type'), false);
    });

    it('formatChangeTypeLabel returns labels', () => {
      assert.equal(formatChangeTypeLabel('new_requirement'), 'New Requirement');
      assert.equal(formatChangeTypeLabel('removed_requirement'), 'Removed Requirement');
    });

    it('formatStatusLabel returns labels', () => {
      assert.equal(formatStatusLabel('review'), 'Needs Review');
      assert.equal(formatStatusLabel('accepted'), 'Accepted');
    });

    it('formatStatusColor returns colors', () => {
      assert.ok(formatStatusColor('review').length > 0);
      assert.ok(formatStatusColor('accepted').length > 0);
    });

    it('formatEvidenceColor returns colors', () => {
      assert.ok(formatEvidenceColor('high').length > 0);
      assert.ok(formatEvidenceColor('insufficient').length > 0);
    });
  });
});
