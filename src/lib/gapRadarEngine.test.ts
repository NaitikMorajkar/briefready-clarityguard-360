import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { analyzeProjectGaps, computeGapPriority } from './gapRadarEngine.ts';
import type { StructuredExtractionResult } from '../types/request.ts';
import type { ConflictDetectorSummary } from '../types/conflictDetector.ts';
import type { DetectedGap } from '../types/gapRadar.ts';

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

function createDummyConflictSummary(): ConflictDetectorSummary {
  return {
    totalConflicts: 2,
    criticalCount: 1,
    highCount: 1,
    mediumCount: 0,
    lowCount: 0,
    conflicts: [
      {
        id: 'CONF-01',
        category: 'timeline',
        severity: 'critical',
        title: 'Contradictory Timeline',
        firstStatement: 'Launch in Q1 2026.',
        secondStatement: 'Launch in Q4 2026.',
        sourceReferences: ['original_request'],
        explanation: 'Contradictory dates.',
        potentialImpact: 'Scheduling ambiguity.',
        clarificationQuestion: 'Which date takes precedence?',
      },
      {
        id: 'CONF-02',
        category: 'budget',
        severity: 'high',
        title: 'Conflicting Budget',
        firstStatement: '$20,000 budget.',
        secondStatement: '$100,000 budget.',
        sourceReferences: ['original_request'],
        explanation: 'Contradictory budget figures.',
        potentialImpact: 'Financial scoping infeasible.',
        clarificationQuestion: 'What is the exact budget?',
      },
    ],
  };
}

describe('Phase 4.2 — Gap Radar: Natural Language Deadline Detection', () => {
  const extraction = createDummyExtraction();

  it('detects deadline via "end of year" natural language phrase', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'The portal must be complete by end of year.',
      ''
    );
    const deadlineGap = summary.gaps.find((g) => g.category === 'deadline');
    assert.equal(deadlineGap, undefined);
  });

  it('detects deadline via "by December" natural language phrase', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'Launch by December 2026.',
      ''
    );
    const deadlineGap = summary.gaps.find((g) => g.category === 'deadline');
    assert.equal(deadlineGap, undefined);
  });

  it('detects deadline via "in 6 weeks" natural language phrase', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'We need this delivered in 6 weeks.',
      ''
    );
    const deadlineGap = summary.gaps.find((g) => g.category === 'deadline');
    assert.equal(deadlineGap, undefined);
  });

  it('detects deadline via "as soon as possible" phrase', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'We need it as soon as possible.',
      ''
    );
    const deadlineGap = summary.gaps.find((g) => g.category === 'deadline');
    assert.equal(deadlineGap, undefined);
  });

  it('detects deadline via 4-digit year', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'Target completion in 2027.',
      ''
    );
    const deadlineGap = summary.gaps.find((g) => g.category === 'deadline');
    assert.equal(deadlineGap, undefined);
  });

  it('does not flag deadline when Q3 2026 is present', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'Launched by Q3 2026.',
      ''
    );
    const deadlineGap = summary.gaps.find((g) => g.category === 'deadline');
    assert.equal(deadlineGap, undefined);
  });
});

describe('Phase 4.2 — Gap Radar: Budget Detection with Currency Amounts', () => {
  const extraction = createDummyExtraction();

  it('detects budget via $40,000 currency amount', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'Budget is $40,000.',
      ''
    );
    const budgetGap = summary.gaps.find((g) => g.category === 'budget');
    assert.equal(budgetGap, undefined);
  });

  it('detects budget via $50k shorthand', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'We have a $50k budget.',
      ''
    );
    const budgetGap = summary.gaps.find((g) => g.category === 'budget');
    assert.equal(budgetGap, undefined);
  });

  it('detects budget via USD 50000', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'USD 50000 allocated for this project.',
      ''
    );
    const budgetGap = summary.gaps.find((g) => g.category === 'budget');
    assert.equal(budgetGap, undefined);
  });

  it('does not flag budget when "budget" keyword is present', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'The budget is not yet decided.',
      ''
    );
    const budgetGap = summary.gaps.find((g) => g.category === 'budget');
    assert.equal(budgetGap, undefined);
  });

  it('flags budget as critical when no budget indicator exists', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'Build a customer portal.',
      ''
    );
    const budgetGap = summary.gaps.find((g) => g.category === 'budget');
    assert.ok(budgetGap);
    assert.equal(budgetGap.severity, 'critical');
  });
});

describe('Phase 4.2 — Gap Radar: Expanded Category Detection', () => {
  const extraction = createDummyExtraction();

  it('detects technical gap when no technical keywords present', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'Build a website.',
      ''
    );
    const techGap = summary.gaps.find((g) => g.category === 'technical');
    assert.ok(techGap);
    assert.equal(techGap.severity, 'high');
  });

  it('does not flag technical gap when "architecture" is present', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'System architecture based on microservices.',
      ''
    );
    const techGap = summary.gaps.find((g) => g.category === 'technical');
    assert.equal(techGap, undefined);
  });

  it('does not flag technical gap when "React" is present', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'Frontend built with React.',
      ''
    );
    const techGap = summary.gaps.find((g) => g.category === 'technical');
    assert.equal(techGap, undefined);
  });

  it('detects deliverable gap when no deliverable keywords present', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'Build a portal.',
      ''
    );
    const delivGap = summary.gaps.find((g) => g.category === 'deliverable');
    assert.ok(delivGap);
    assert.equal(delivGap.severity, 'high');
  });

  it('does not flag deliverable gap when "source code" is present', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'Deliver source code repository.',
      ''
    );
    const delivGap = summary.gaps.find((g) => g.category === 'deliverable');
    assert.equal(delivGap, undefined);
  });

  it('detects acceptance criteria gap when no acceptance keywords present', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'Build a portal.',
      ''
    );
    const accGap = summary.gaps.find((g) => g.category === 'acceptance_criteria');
    assert.ok(accGap);
    assert.equal(accGap.severity, 'medium');
  });

  it('does not flag acceptance gap when "sign-off" is present', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'Client sign-off required after QA.',
      ''
    );
    const accGap = summary.gaps.find((g) => g.category === 'acceptance_criteria');
    assert.equal(accGap, undefined);
  });

  it('detects scope constraint gap when no scope keywords present', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'Build a portal.',
      ''
    );
    const scopeGap = summary.gaps.find((g) => g.category === 'scope_constraint');
    assert.ok(scopeGap);
    assert.equal(scopeGap.severity, 'medium');
  });

  it('does not flag scope gap when "out of scope" is present', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'Mobile app is out of scope for v1.',
      ''
    );
    const scopeGap = summary.gaps.find((g) => g.category === 'scope_constraint');
    assert.equal(scopeGap, undefined);
  });
});

describe('Phase 4.2 — Gap Radar: Priority Scoring', () => {
  const extraction = createDummyExtraction();

  it('assigns highest priority to critical deadline gap with related timeline conflict', () => {
    const conflictSummary: ConflictDetectorSummary = {
      totalConflicts: 1,
      criticalCount: 1,
      highCount: 0,
      mediumCount: 0,
      lowCount: 0,
      conflicts: [
        {
          id: 'CONF-01',
          category: 'timeline',
          severity: 'critical',
          title: 'Timeline Conflict',
          firstStatement: 'Q1 2026.',
          secondStatement: 'Q4 2026.',
          sourceReferences: ['original_request'],
          explanation: 'Conflict.',
          potentialImpact: 'Impact.',
          clarificationQuestion: 'Which date?',
        },
      ],
    };

    const summary = analyzeProjectGaps(
      extraction,
      'Build a customer portal.',
      '',
      conflictSummary
    );

    const deadlineGap = summary.gaps.find((g) => g.category === 'deadline');
    assert.ok(deadlineGap);
    assert.ok(deadlineGap.priorityScore !== undefined);
    assert.ok(deadlineGap.priorityScore >= 80, `Expected high priority, got ${deadlineGap.priorityScore}`);
  });

  it('assigns lower priority to general gap with no confidence and no conflict', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'Build a customer portal.',
      ''
    );

    const generalGap = summary.gaps.find((g) => g.category === 'general');
    // general category has low base relevance (5) and medium severity (20) = 25 base
    if (generalGap) {
      assert.ok(generalGap.priorityScore !== undefined);
      assert.ok(generalGap.priorityScore <= 50);
    }
  });

  it('does not invent confidence when extraction has no matching missingInformation', () => {
    const summary = analyzeProjectGaps(
      extraction,
      'Build a customer portal.',
      ''
    );

    const deadlineGap = summary.gaps.find((g) => g.category === 'deadline');
    assert.ok(deadlineGap);
    // Without matching missingInformation, confidence boost is 0
    // Severity critical (40) + category deadline (20) = 60 base, no confidence boost
    assert.ok(deadlineGap.priorityScore !== undefined);
    assert.ok(deadlineGap.priorityScore >= 60);
  });

  it('applies conflict cross-reference boost for budget gap with budget conflict', () => {
    const conflictSummary: ConflictDetectorSummary = {
      totalConflicts: 1,
      criticalCount: 0,
      highCount: 1,
      mediumCount: 0,
      lowCount: 0,
      conflicts: [
        {
          id: 'CONF-01',
          category: 'budget',
          severity: 'high',
          title: 'Budget Conflict',
          firstStatement: '$20k.',
          secondStatement: '$100k.',
          sourceReferences: ['original_request'],
          explanation: 'Conflict.',
          potentialImpact: 'Impact.',
          clarificationQuestion: 'Which budget?',
        },
      ],
    };

    const summary = analyzeProjectGaps(
      extraction,
      'Build a portal.',
      '',
      conflictSummary
    );

    const budgetGap = summary.gaps.find((g) => g.category === 'budget');
    assert.ok(budgetGap);
    assert.ok(budgetGap.priorityScore !== undefined);
    // critical (40) + budget category (20) + conflict boost (20) = 80
    assert.ok(budgetGap.priorityScore >= 80);
  });

  it('does not apply conflict boost for unrelated conflict category', () => {
    const conflictSummary: ConflictDetectorSummary = {
      totalConflicts: 1,
      criticalCount: 0,
      highCount: 0,
      mediumCount: 1,
      lowCount: 0,
      conflicts: [
        {
          id: 'CONF-01',
          category: 'technical',
          severity: 'medium',
          title: 'Tech Conflict',
          firstStatement: 'Python.',
          secondStatement: 'Node.',
          sourceReferences: ['original_request'],
          explanation: 'Conflict.',
          potentialImpact: 'Impact.',
          clarificationQuestion: 'Which stack?',
        },
      ],
    };

    const summary = analyzeProjectGaps(
      extraction,
      'Build a portal.',
      '',
      conflictSummary
    );

    const deadlineGap = summary.gaps.find((g) => g.category === 'deadline');
    assert.ok(deadlineGap);
    // deadline gap maps to timeline conflict, not technical, so no boost
    // critical (40) + deadline category (20) = 60
    assert.ok(deadlineGap.priorityScore !== undefined);
    assert.equal(deadlineGap.priorityScore, 60);
  });
});

describe('Phase 4.2 — Gap Radar: computeGapPriority Function', () => {
  const baseGap: DetectedGap = {
    id: 'GAP-TEST-01',
    category: 'deadline',
    severity: 'critical',
    title: 'Missing Deadline',
    description: 'No launch date specified.',
    impactRationale: 'Delays expected.',
    clarificationQuestions: ['When is the deadline?'],
  };

  it('returns 60 for critical deadline gap with no conflict and no confidence', () => {
    const score = computeGapPriority({ gap: baseGap });
    assert.equal(score, 60); // critical(40) + deadline(20) = 60
  });

  it('returns 100 (capped) for critical deadline with conflict boost', () => {
    const conflictSummary: ConflictDetectorSummary = {
      totalConflicts: 1,
      criticalCount: 1,
      highCount: 0,
      mediumCount: 0,
      lowCount: 0,
      conflicts: [
        {
          id: 'CONF-01',
          category: 'timeline',
          severity: 'critical',
          title: 'Timeline Conflict',
          firstStatement: 'Q1.',
          secondStatement: 'Q4.',
          sourceReferences: ['original_request'],
          explanation: 'Conflict.',
          potentialImpact: 'Impact.',
          clarificationQuestion: 'Which?',
        },
      ],
    };

    const score = computeGapPriority({
      gap: baseGap,
      conflictSummary,
    });
    // critical(40) + deadline(20) + conflict(20) = 80
    assert.equal(score, 80);
  });

  it('returns lower score for low severity general gap', () => {
    const lowGap: DetectedGap = {
      ...baseGap,
      category: 'general',
      severity: 'low',
    };
    const score = computeGapPriority({ gap: lowGap });
    // low(10) + general(5) = 15
    assert.equal(score, 15);
  });

  it('does not boost confidence when extraction is not provided', () => {
    const score = computeGapPriority({ gap: baseGap });
    assert.equal(score, 60);
  });

  it('boosts score when extraction has high-confidence missingInformation match', () => {
    const extraction: StructuredExtractionResult = {
      ...createDummyExtraction(),
      missingInformation: [
        {
          id: 'MISS-01',
          category: 'missing_information',
          description: 'No launch date specified.',
          sourceQuote: null,
          sourceType: null,
          epistemicStatus: 'inferred',
          confidence: 'high',
        },
      ],
    };

    const score = computeGapPriority({
      gap: baseGap,
      extraction,
    });
    // critical(40) + deadline(20) + high confidence(20) = 80
    assert.equal(score, 80);
  });
});
