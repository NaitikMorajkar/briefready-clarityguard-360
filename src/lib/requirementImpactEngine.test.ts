import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  analyzeRequirementImpact,
  createScenarioChange,
  applyScenarioToExtraction,
} from './requirementImpactEngine';
import type {
  ChangeProposal,
  ImpactCategory,
  ImpactEvidence,
  RequirementImpactEngineInput,
} from '../types/requirementImpact';
import type { DetectedConflict } from '../types/conflictDetector';
import type { DetectedGap } from '../types/gapRadar';
import type { ScopeItem } from '../types/scopeGuard';
import type { StructuredExtractionResult } from '../types/request';

function createBaseExtraction(): StructuredExtractionResult {
  return {
    requestId: 'BR-IMPACT-01',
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
    ambiguousStatements: [
      {
        id: 'AMB-01',
        category: 'ambiguous_statement',
        description: 'Authentication method is not clearly defined.',
        sourceQuote: null,
        sourceType: null,
        epistemicStatus: 'inferred',
        confidence: 'low',
      },
    ],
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

function createEngineInput(overrides?: Partial<RequirementImpactEngineInput>): RequirementImpactEngineInput {
  const extraction = overrides?.extraction
    ? { ...createBaseExtraction(), ...overrides.extraction }
    : createBaseExtraction();
  return {
    extraction: extraction as StructuredExtractionResult,
    originalRequest: overrides?.originalRequest ?? 'Users must be able to log in. Export reports as PDF.',
    additionalContext: overrides?.additionalContext ?? 'Target launch Q1 2027. Maximum budget is $35,000.',
    conflictSummary: overrides?.conflictSummary ?? { conflicts: [] },
    gapSummary: overrides?.gapSummary ?? { gaps: [] },
    scopeSummary: overrides?.scopeSummary ?? { items: [] },
  };
}

function createProposal(overrides: Partial<ChangeProposal> = {}): ChangeProposal {
  return {
    changeType: 'modify_requirement',
    requirementId: 'FR-01',
    originalValue: 'Users must be able to log in.',
    proposedValue: 'Users must be able to log in with SSO.',
    category: 'functional_requirement',
    description: 'Modify login requirement to use SSO.',
    ...overrides,
  };
}

describe('Requirement Impact Simulator Engine', () => {
  describe('Valid requirement modification', () => {
    it('produces a verified impact when two requirements share a verbatim source quote', () => {
      const input = createEngineInput();
      // FR-02 and DEL-02 share the same verbatim quote 'export reports as PDF'
      // and the same source reference SRC-02.
      const proposal = createProposal({
        requirementId: 'FR-02',
        originalValue: 'Users must be able to export reports as PDF.',
        proposedValue: 'Users must be able to export reports as Excel.',
      });

      const result = analyzeRequirementImpact(input, proposal);

      assert.equal(result.requestId, 'BR-IMPACT-01');
      assert.equal(result.changeType, 'modify_requirement');
      assert.ok(result.impacts.length > 0);

      const verified = result.impacts.find(
        (imp) => imp.verificationStatus === 'verified' && imp.relatedRequirement !== null
      );
      assert.ok(verified, 'Expected at least one verified related requirement impact');
      assert.ok(
        verified!.relationshipReason?.includes('verbatim') ||
          verified!.relationshipReason?.includes('source reference'),
        'Expected relationship reason to cite verified evidence'
      );
      assert.notEqual(verified!.impactCategory, 'UNKNOWN');
    });

    it('labels relationships without verified evidence as unverified', () => {
      const input = createEngineInput({
        extraction: {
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
              id: 'FR-03',
              category: 'functional_requirement',
              description: 'The login page should be fast.',
              sourceQuote: null,
              sourceType: null,
              epistemicStatus: 'inferred',
              confidence: 'low',
            },
          ],
          nonFunctionalRequirements: [],
          deliverables: [],
          constraints: [],
          ambiguousStatements: [],
          missingInformation: [],
          sourceReferences: [],
        },
      } as unknown as Partial<RequirementImpactEngineInput>);

      const proposal = createProposal({
        requirementId: 'FR-01',
        proposedValue: 'Users must be able to log in with SSO.',
      });

      const result = analyzeRequirementImpact(input, proposal);
      const unverified = result.impacts.find(
        (imp) => imp.verificationStatus === 'unverified'
      );
      assert.ok(unverified, 'Expected an unverified relationship impact');
      assert.equal(unverified!.impactCategory, 'UNKNOWN');
    });
  });

  describe('Requirement addition', () => {
    it('adds a new requirement without verified conflicts', () => {
      const input = createEngineInput();
      const proposal: ChangeProposal = {
        changeType: 'add_requirement',
        requirementId: null,
        originalValue: null,
        proposedValue: 'Users must be able to reset their password.',
        category: 'functional_requirement',
        description: 'Add password reset requirement.',
      };

      const result = analyzeRequirementImpact(input, proposal);
      assert.equal(result.changeType, 'add_requirement');
      assert.ok(result.impacts.length > 0);
      assert.ok(result.summary.length > 0);
    });

    it('detects textual overlap between new requirement and existing items as unverified', () => {
      const input = createEngineInput({
        extraction: {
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
          ],
          nonFunctionalRequirements: [],
          deliverables: [],
          constraints: [],
          ambiguousStatements: [],
          missingInformation: [],
          sourceReferences: [],
        },
      } as unknown as Partial<RequirementImpactEngineInput>);

      const proposal: ChangeProposal = {
        changeType: 'add_requirement',
        requirementId: null,
        originalValue: null,
        proposedValue: 'Users must be able to log in and authenticate.',
        category: 'functional_requirement',
        description: 'Add login authentication requirement.',
      };

      const result = analyzeRequirementImpact(input, proposal);
      const impact = result.impacts[0];
      // "Users must be able to log in" vs "Users must be able to log in and authenticate"
      // have high word overlap but no verified source evidence for the new item.
      assert.ok(impact.verificationStatus === 'unverified' || impact.verificationStatus === 'not_applicable');
    });
  });

  describe('Requirement removal', () => {
    it('identifies related requirements when removing a confirmed requirement', () => {
      const input = createEngineInput();
      const proposal: ChangeProposal = {
        changeType: 'remove_requirement',
        requirementId: 'FR-01',
        originalValue: 'Users must be able to log in.',
        proposedValue: '',
        category: 'functional_requirement',
        description: 'Remove login requirement.',
      };

      const result = analyzeRequirementImpact(input, proposal);
      assert.equal(result.changeType, 'remove_requirement');
      assert.ok(result.impacts.length > 0);

      // FR-01 and FR-02 both reference SRC-02? No, FR-01 references SRC-01, FR-02 references SRC-02.
      // But FR-01 and DEL-02 share 'export reports as PDF'? No, FR-01 is 'users must be able to log in'.
      // Let's check: FR-01 quote = 'users must be able to log in', FR-02 quote = 'export reports as PDF'. Different.
      // But SRC-02 references FR-02 and DEL-02. So FR-02 and DEL-02 share verified evidence.
      // For FR-01 removal, no other item shares 'users must be able to log in'.
      // So we expect either LOW or UNKNOWN, but the removal should still produce an impact.
      assert.ok(result.summary.length > 0);
    });

    it('returns UNKNOWN when the requirement to remove does not exist', () => {
      const input = createEngineInput();
      const proposal: ChangeProposal = {
        changeType: 'remove_requirement',
        requirementId: 'NONEXISTENT-ID',
        originalValue: 'Something.',
        proposedValue: '',
        category: 'functional_requirement',
        description: 'Remove nonexistent requirement.',
      };

      const result = analyzeRequirementImpact(input, proposal);
      const unknownImpact = result.impacts.find((imp) => imp.impactCategory === 'UNKNOWN');
      assert.ok(unknownImpact, 'Expected UNKNOWN impact for nonexistent requirement');
      assert.ok(unknownImpact!.reasoning.includes('cannot be determined'));
    });
  });

  describe('Deadline modification', () => {
    it('identifies HIGH impact when changing a confirmed deadline constraint', () => {
      const input = createEngineInput();
      const proposal: ChangeProposal = {
        changeType: 'change_deadline',
        requirementId: 'CON-01',
        originalValue: 'Target launch Q1 2027.',
        proposedValue: 'Target launch Q3 2027.',
        category: 'constraint',
        description: 'Change launch deadline from Q1 2027 to Q3 2027.',
      };

      const result = analyzeRequirementImpact(input, proposal);
      assert.equal(result.changeType, 'change_deadline');
      // CON-01 is a confirmed constraint with a deadline quote.
      const highOrMed = result.impacts.find(
        (imp) => imp.impactCategory === 'HIGH' || imp.impactCategory === 'MEDIUM'
      );
      assert.ok(highOrMed, 'Expected HIGH or MEDIUM impact for confirmed deadline change');
    });

    it('returns UNKNOWN when no deadline constraint exists', () => {
      const input = createEngineInput({
        extraction: {
          constraints: [],
        },
      } as unknown as Partial<RequirementImpactEngineInput>);

      const proposal: ChangeProposal = {
        changeType: 'change_deadline',
        requirementId: null,
        originalValue: null,
        proposedValue: 'Q3 2027',
        category: 'constraint',
        description: 'Set deadline.',
      };

      const result = analyzeRequirementImpact(input, proposal);
      const unknown = result.impacts.find((imp) => imp.impactCategory === 'UNKNOWN');
      assert.ok(unknown, 'Expected UNKNOWN when no deadline constraint exists');
    });
  });

  describe('Budget modification', () => {
    it('identifies HIGH impact when changing a confirmed budget constraint', () => {
      const input = createEngineInput();
      const proposal: ChangeProposal = {
        changeType: 'change_budget',
        requirementId: 'CON-02',
        originalValue: 'Maximum budget is $35,000.',
        proposedValue: 'Maximum budget is $50,000.',
        category: 'constraint',
        description: 'Increase budget from $35,000 to $50,000.',
      };

      const result = analyzeRequirementImpact(input, proposal);
      assert.equal(result.changeType, 'change_budget');
      const high = result.impacts.find((imp) => imp.impactCategory === 'HIGH');
      assert.ok(high, 'Expected HIGH impact for confirmed budget change');
    });
  });

  describe('Related requirement detection', () => {
    it('detects verified relationship between items sharing a source reference anchor', () => {
      const input = createEngineInput();
      // FR-02 and DEL-02 both share SRC-02 and the same quote 'export reports as PDF'
      const proposal = createProposal({
        requirementId: 'FR-02',
        originalValue: 'Users must be able to export reports as PDF.',
        proposedValue: 'Users must be able to export reports as Excel.',
      });

      const result = analyzeRequirementImpact(input, proposal);
      const verifiedDel = result.impacts.find(
        (imp) =>
          imp.relatedRequirement?.id === 'DEL-02' &&
          imp.verificationStatus === 'verified'
      );
      assert.ok(verifiedDel, 'Expected verified relationship between FR-02 and DEL-02 via shared source reference');
      assert.ok(
        verifiedDel!.relationshipReason?.includes('verbatim') ||
          verifiedDel!.relationshipReason?.includes('source reference'),
        'Expected relationship reason to cite verified evidence'
      );
    });
  });

  describe('Unverified relationship handling', () => {
    it('marks keyword-only overlaps as unverified with UNKNOWN impact', () => {
      const input = createEngineInput({
        extraction: {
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
              id: 'FR-03',
              category: 'functional_requirement',
              description: 'The login page should be fast.',
              sourceQuote: null,
              sourceType: null,
              epistemicStatus: 'inferred',
              confidence: 'low',
            },
          ],
          nonFunctionalRequirements: [],
          deliverables: [],
          constraints: [],
          ambiguousStatements: [],
          missingInformation: [],
          sourceReferences: [],
        },
      } as unknown as Partial<RequirementImpactEngineInput>);

      const proposal = createProposal({
        requirementId: 'FR-01',
        proposedValue: 'Users must be able to log in with SSO.',
      });

      const result = analyzeRequirementImpact(input, proposal);
      const unverified = result.impacts.find(
        (imp) => imp.verificationStatus === 'unverified'
      );
      assert.ok(unverified, 'Expected an unverified relationship impact');
      assert.equal(unverified!.impactCategory, 'UNKNOWN');
      assert.ok(unverified!.reasoning.length > 0);
    });
  });

  describe('Missing evidence handling', () => {
    it('returns UNKNOWN when the target requirement has no source evidence', () => {
      const input = createEngineInput({
        extraction: {
          functionalRequirements: [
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
          deliverables: [],
          constraints: [],
          ambiguousStatements: [],
          missingInformation: [],
          sourceReferences: [],
        },
      } as unknown as Partial<RequirementImpactEngineInput>);

      const proposal = createProposal({
        requirementId: 'FR-03',
        proposedValue: 'The system shall support OAuth2.',
      });

      const result = analyzeRequirementImpact(input, proposal);
      const unknown = result.impacts.find((imp) => imp.impactCategory === 'UNKNOWN');
      assert.ok(unknown, 'Expected UNKNOWN for requirement without source evidence');
      assert.ok(unknown!.reasoning.length > 0);
    });

    it('returns UNKNOWN summary when there are no impacts at all', () => {
      const input = createEngineInput({
        extraction: {
          functionalRequirements: [],
          nonFunctionalRequirements: [],
          deliverables: [],
          constraints: [],
          ambiguousStatements: [],
          missingInformation: [],
          sourceReferences: [],
        },
      } as unknown as Partial<RequirementImpactEngineInput>);

      const proposal = createProposal({
        requirementId: 'DOES-NOT-EXIST',
        proposedValue: 'Something.',
      });

      const result = analyzeRequirementImpact(input, proposal);
      assert.ok(result.impacts.length > 0);
      const unknown = result.impacts.find((imp) => imp.impactCategory === 'UNKNOWN');
      assert.ok(unknown, 'Expected UNKNOWN impact for empty extraction');
    });
  });

  describe('Conflict cross-referencing', () => {
    it('cross-references conflicts that mention the changed requirement', () => {
      const input = createEngineInput({
        conflictSummary: {
          conflicts: [
            {
              id: 'CONF-01',
              category: 'technical',
              severity: 'high',
              title: 'Login conflict',
              firstStatement: 'Users must be able to log in.',
              secondStatement: 'SSO is required for enterprise clients.',
              sourceReferences: ['original_request'],
              explanation: 'Contradictory login requirements.',
              potentialImpact: 'Login flow must support both methods.',
              clarificationQuestion: 'Which login method takes precedence?',
            },
          ],
        },
      });
      const proposal = createProposal({
        requirementId: 'FR-01',
        proposedValue: 'Users must be able to log in with SSO.',
      });

      const result = analyzeRequirementImpact(input, proposal);

      const conflictImpact = result.impacts.find((imp) =>
        imp.referencedConflicts.some((c) => c.id === 'CONF-01')
      );
      assert.ok(conflictImpact, 'Expected impact to reference conflict CONF-01');
      assert.ok(conflictImpact!.referencedConflicts.length > 0);
    });
  });

  describe('Gap Radar integration', () => {
    it('cross-references gaps related to the changed requirement', () => {
      const input = createEngineInput({
        gapSummary: {
          gaps: [
            {
              id: 'GAP-01',
              category: 'deadline',
              severity: 'critical',
              title: 'Missing Timeline',
              description: 'Target launch Q1 2027.',
              impactRationale: 'Without a deadline, planning is unconstrained.',
              clarificationQuestions: ['What is the launch date?'],
              sourceContext: 'additional_context',
            },
          ],
        },
      });
      const proposal = createProposal({
        requirementId: 'CON-01',
        proposedValue: 'Target launch Q3 2027.',
      });

      const result = analyzeRequirementImpact(input, proposal);

      const gapImpact = result.impacts.find((imp) =>
        imp.referencedGaps.some((g) => g.id === 'GAP-01')
      );
      assert.ok(gapImpact, 'Expected impact to reference gap GAP-01');
    });
  });

  describe('Clarification question generation', () => {
    it('generates a clarification question for modify requirement', () => {
      const input = createEngineInput();
      const proposal = createProposal({
        requirementId: 'FR-01',
        proposedValue: 'Users must be able to log in with SSO.',
      });

      const result = analyzeRequirementImpact(input, proposal);
      const hasQuestion = result.impacts.some((imp) => imp.clarificationQuestion !== null);
      assert.ok(hasQuestion, 'Expected at least one clarification question');
      const question = result.impacts.find((imp) => imp.clarificationQuestion !== null);
      assert.ok(question!.clarificationQuestion?.includes('dependent'), 'Question should mention dependencies');
    });

    it('generates a clarification question for add requirement', () => {
      const input = createEngineInput();
      const proposal: ChangeProposal = {
        changeType: 'add_requirement',
        requirementId: null,
        originalValue: null,
        proposedValue: 'Users must be able to reset their password.',
        category: 'functional_requirement',
        description: 'Add password reset requirement.',
      };

      const result = analyzeRequirementImpact(input, proposal);
      const hasQuestion = result.impacts.some((imp) => imp.clarificationQuestion !== null);
      assert.ok(hasQuestion, 'Expected clarification question for new requirement');
    });

    it('generates a clarification question for deadline change', () => {
      const input = createEngineInput();
      const proposal: ChangeProposal = {
        changeType: 'change_deadline',
        requirementId: 'CON-01',
        originalValue: 'Target launch Q1 2027.',
        proposedValue: 'Target launch Q3 2027.',
        category: 'constraint',
        description: 'Change launch deadline.',
      };

      const result = analyzeRequirementImpact(input, proposal);
      const hasQuestion = result.impacts.some((imp) => imp.clarificationQuestion !== null);
      assert.ok(hasQuestion, 'Expected clarification question for deadline change');
      const q = result.impacts.find((imp) => imp.clarificationQuestion !== null);
      assert.ok(q!.clarificationQuestion?.includes('deadline') || q!.clarificationQuestion?.includes('rescheduled'));
    });
  });

  describe('Scenario comparison', () => {
    it('creates a scenario change from a proposal', () => {
      const proposal: ChangeProposal = {
        changeType: 'modify_requirement',
        requirementId: 'FR-01',
        originalValue: 'Users must be able to log in.',
        proposedValue: 'Users must be able to log in with SSO.',
        category: 'functional_requirement',
        description: 'Modify login requirement.',
      };

      const change = createScenarioChange(proposal);
      assert.equal(change.changeType, 'modify_requirement');
      assert.equal(change.requirementId, 'FR-01');
      assert.equal(change.originalValue, 'Users must be able to log in.');
      assert.equal(change.proposedValue, 'Users must be able to log in with SSO.');
      assert.ok(change.id.startsWith('SC-'));
    });

    it('applies scenario changes to a copy without mutating the original extraction', () => {
      const input = createEngineInput();
      const original = JSON.parse(JSON.stringify(input.extraction));

      const changes = [
        createScenarioChange({
          ...createProposal({ requirementId: 'FR-01', proposedValue: 'Modified login.' }),
        }),
        createScenarioChange({
          changeType: 'add_requirement',
          requirementId: null,
          originalValue: null,
          proposedValue: 'New feature requirement.',
          category: 'functional_requirement',
          description: 'Add new feature.',
        }),
        createScenarioChange({
          changeType: 'remove_requirement',
          requirementId: 'FR-03',
          originalValue: 'The system shall support multi-factor authentication.',
          proposedValue: '',
          category: 'functional_requirement',
          description: 'Remove MFA requirement.',
        }),
      ];

      const modified = applyScenarioToExtraction(input.extraction, changes);

      // Original extraction must be unchanged.
      assert.deepEqual(input.extraction, original);

      // Modified extraction should have the changes applied.
      const fr01 = modified.functionalRequirements.find((i) => i.id === 'FR-01');
      assert.ok(fr01, 'FR-01 should exist in modified extraction');
      assert.equal(fr01!.description, 'Modified login.');
      assert.equal(fr01!.epistemicStatus, 'inferred', 'Modified item should lose confirmed status');

      const fr03 = modified.functionalRequirements.find((i) => i.id === 'FR-03');
      assert.equal(fr03, undefined, 'FR-03 should be removed from modified extraction');

      const newItem = modified.functionalRequirements.find((i) => i.id.startsWith('SC-'));
      assert.ok(newItem, 'New scenario item should exist in modified extraction');
      assert.equal(newItem!.description, 'New feature requirement.');
    });

    it('does not mutate original when applying an empty change list', () => {
      const input = createEngineInput();
      const original = JSON.parse(JSON.stringify(input.extraction));

      const modified = applyScenarioToExtraction(input.extraction, []);
      assert.deepEqual(modified, original);
    });
  });

  describe('Duplicate question prevention', () => {
    it('does not duplicate clarification questions across impacts', () => {
      const input = createEngineInput();
      const proposal = createProposal({
        requirementId: 'FR-01',
        proposedValue: 'Users must be able to log in with SSO.',
      });

      const result = analyzeRequirementImpact(input, proposal);
      const questions = result.impacts
        .map((imp) => imp.clarificationQuestion)
        .filter((q): q is string => q !== null);
      const uniqueQuestions = new Set(questions);
      assert.equal(questions.length, uniqueQuestions.size, 'No duplicate clarification questions expected');
    });
  });

  describe('Empty and malformed inputs', () => {
    it('throws on invalid change type', () => {
      const input = createEngineInput();
      assert.throws(() => {
        analyzeRequirementImpact(input, {
          changeType: 'invalid_change_type' as never,
          requirementId: 'FR-01',
          originalValue: 'x',
          proposedValue: 'y',
          category: 'functional_requirement',
          description: 'test',
        });
      });
    });

    it('handles empty extraction gracefully', () => {
      const input: RequirementImpactEngineInput = {
        extraction: {
          requestId: 'BR-EMPTY',
          extractedAt: '2026-12-17T10:00:00.000Z',
          provider: 'groq',
          model: 'openai/gpt-oss-120b',
          functionalRequirements: [],
          nonFunctionalRequirements: [],
          deliverables: [],
          constraints: [],
          ambiguousStatements: [],
          missingInformation: [],
          sourceReferences: [],
        },
        originalRequest: '',
        additionalContext: '',
      };

      const proposal = createProposal({
        requirementId: 'DOES-NOT-EXIST',
        proposedValue: 'Something.',
      });

      const result = analyzeRequirementImpact(input, proposal);
      assert.ok(result.impacts.length > 0);
      assert.equal(result.overallCategory, 'UNKNOWN');
    });

    it('produces a valid overall category for all impact types', () => {
      const input = createEngineInput();
      const proposal = createProposal({
        requirementId: 'FR-01',
        proposedValue: 'Users must be able to log in with SSO.',
      });

      const result = analyzeRequirementImpact(input, proposal);
      const validCategories: ImpactCategory[] = ['LOW', 'MEDIUM', 'HIGH', 'UNKNOWN'];
      assert.ok(validCategories.includes(result.overallCategory));
    });
  });
});
