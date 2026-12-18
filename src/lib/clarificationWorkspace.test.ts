import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  generateContextualQuestions,
  classifyQuestionPriority,
  computeClarificationSummary,
  createClarificationWorkspaceState,
  recordClarificationAnswer,
  toggleClarificationResolved,
  resetDuplicateRegistry,
} from './clarificationWorkspace.ts';
import type { ClarificationQuestion } from '../types/clarification';
import type { DetectedGap } from '../types/gapRadar';
import type { DetectedConflict } from '../types/conflictDetector';
import type { ScopeItem } from '../types/scopeGuard';

function createDummyGapSummary(): { gaps: DetectedGap[] } {
  return {
    gaps: [
      {
        id: 'GAP-01',
        category: 'deadline',
        severity: 'critical',
        title: 'Missing Project Timeline',
        description: 'No launch date specified.',
        impactRationale: 'Without a deadline, planning is unconstrained.',
        clarificationQuestions: [
          'What is the target launch date or hard deadline for this project?',
          'Are there intermediate milestones?',
        ],
        sourceContext: 'Scanned original request.',
      },
      {
        id: 'GAP-02',
        category: 'budget',
        severity: 'critical',
        title: 'Missing Budget',
        description: 'No budget ceiling mentioned.',
        impactRationale: 'Financial scoping is infeasible without a budget.',
        clarificationQuestions: ['What is the allocated budget for this project?'],
        sourceContext: 'Scanned original request.',
      },
      {
        id: 'GAP-03',
        category: 'technical',
        severity: 'high',
        title: 'Unspecified Technical Stack',
        description: 'No technology stack named.',
        impactRationale: 'Architecture decisions cannot proceed.',
        clarificationQuestions: ['What is the required technology stack?'],
        sourceContext: 'Scanned original request.',
      },
      {
        id: 'GAP-04',
        category: 'general',
        severity: 'low',
        title: 'Minor Gap',
        description: 'A minor unspecified detail.',
        impactRationale: 'Low impact.',
        clarificationQuestions: ['Minor clarification question.'],
        sourceContext: 'Scanned original request.',
      },
    ],
  };
}

function createDummyConflictSummary(): { conflicts: DetectedConflict[] } {
  return {
    conflicts: [
      {
        id: 'CONF-01',
        category: 'timeline',
        severity: 'critical',
        title: 'Contradictory Timeline',
        firstStatement: 'Launch in Q1 2026.',
        secondStatement: 'Launch in Q4 2026.',
        sourceReferences: ['original_request'],
        explanation: 'Contradictory dates create scheduling ambiguity.',
        potentialImpact: 'Resource planning conflicts.',
        clarificationQuestion: 'Which exact deadline takes precedence?',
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
        clarificationQuestion: 'What is the exact approved budget limit?',
      },
    ],
  };
}

function createDummyScopeSummary(): { items: ScopeItem[] } {
  return {
    items: [
      {
        id: 'SCOPE-01',
        title: 'Ambiguous Scope Item',
        description: 'A scope item needing clarification.',
        classification: 'needs_clarification',
        severity: 'medium',
        sourceQuote: null,
        sourceType: null,
        explanation: 'Scope boundary is unclear.',
        potentialImpact: 'Scope creep risk.',
        recommendedAction: 'Clarify whether this feature is in scope.',
      },
      {
        id: 'SCOPE-02',
        title: 'In Scope Item',
        description: 'Confirmed in scope.',
        classification: 'in_scope',
        severity: 'low',
        sourceQuote: 'Some quote',
        sourceType: 'original_request',
        explanation: 'Confirmed.',
        potentialImpact: 'Core feature.',
        recommendedAction: 'Build in sprint 1.',
      },
    ],
  };
}

describe('Phase 4.3 — Client Clarification Workspace: Question Generation', () => {
  it('generates questions from gaps with why-it-matters explanations', () => {
    resetDuplicateRegistry();
    const questions = generateContextualQuestions(
      createDummyGapSummary(),
      { conflicts: [] },
      { items: [] }
    );

    assert.ok(questions.length > 0);
    const deadlineQ = questions.find((q) => q.id === 'GAP-01');
    assert.ok(deadlineQ);
    assert.equal(deadlineQ.sourceEngine, 'gap_radar');
    assert.equal(deadlineQ.category, 'DEADLINE GAP');
    assert.ok(deadlineQ.question.length > 0);
    assert.ok(deadlineQ.whyItMatters.length > 0);
    assert.equal(deadlineQ.severity, 'critical');
    assert.equal(deadlineQ.priority, 'critical');
  });

  it('generates questions from conflicts', () => {
    resetDuplicateRegistry();
    const questions = generateContextualQuestions(
      { gaps: [] },
      createDummyConflictSummary(),
      { items: [] }
    );

    const conflictQ = questions.find((q) => q.id === 'CONF-01');
    assert.ok(conflictQ);
    assert.equal(conflictQ.sourceEngine, 'conflict_detector');
    assert.equal(conflictQ.category, 'TIMELINE CONFLICT');
    assert.ok(conflictQ.question.length > 0);
    assert.ok(conflictQ.whyItMatters.length > 0);
    assert.equal(conflictQ.severity, 'critical');
    assert.equal(conflictQ.priority, 'critical');
  });

  it('generates questions from scope guard needs_clarification items', () => {
    resetDuplicateRegistry();
    const questions = generateContextualQuestions(
      { gaps: [] },
      { conflicts: [] },
      createDummyScopeSummary()
    );

    const scopeQ = questions.find((q) => q.id === 'SCOPE-01');
    assert.ok(scopeQ);
    assert.equal(scopeQ.sourceEngine, 'scope_guard');
    assert.equal(scopeQ.category, 'AMBIGUOUS SCOPE');
    assert.ok(scopeQ.question.length > 0);
    assert.equal(scopeQ.severity, 'medium');
    assert.equal(scopeQ.priority, 'optional');
  });

  it('does not generate questions from in_scope scope items', () => {
    resetDuplicateRegistry();
    const questions = generateContextualQuestions(
      { gaps: [] },
      { conflicts: [] },
      createDummyScopeSummary()
    );

    const scopeQ = questions.find((q) => q.id === 'SCOPE-02');
    assert.equal(scopeQ, undefined);
  });

  it('prevents duplicate questions across sources', () => {
    resetDuplicateRegistry();
    // Two gaps with the same first clarification question
    const dupGapSummary: { gaps: DetectedGap[] } = {
      gaps: [
        {
          id: 'GAP-DUP-1',
          category: 'deadline',
          severity: 'critical',
          title: 'Dup 1',
          description: 'No date.',
          impactRationale: 'Rationale 1.',
          clarificationQuestions: ['What is the launch date?'],
          sourceContext: 'ctx',
        },
        {
          id: 'GAP-DUP-2',
          category: 'deadline',
          severity: 'critical',
          title: 'Dup 2',
          description: 'No date.',
          impactRationale: 'Rationale 2.',
          clarificationQuestions: ['What is the launch date?'],
          sourceContext: 'ctx',
        },
      ],
    };

    const questions = generateContextualQuestions(
      dupGapSummary,
      { conflicts: [] },
      { items: [] }
    );

    const launchDateQuestions = questions.filter(
      (q) => q.question === 'What is the launch date?'
    );
    assert.equal(launchDateQuestions.length, 1, 'Duplicate question should be suppressed');
  });

  it('respects pre-resolved clarification IDs', () => {
    resetDuplicateRegistry();
    const questions = generateContextualQuestions(
      createDummyGapSummary(),
      { conflicts: [] },
      { items: [] },
      ['GAP-01']
    );

    const deadlineQ = questions.find((q) => q.id === 'GAP-01');
    assert.ok(deadlineQ);
    assert.equal(deadlineQ.resolved, true);

    const budgetQ = questions.find((q) => q.id === 'GAP-02');
    assert.ok(budgetQ);
    assert.equal(budgetQ.resolved, false);
  });

  it('handles empty inputs gracefully', () => {
    resetDuplicateRegistry();
    const questions = generateContextualQuestions(
      { gaps: [] },
      { conflicts: [] },
      { items: [] }
    );
    assert.equal(questions.length, 0);
  });

  it('handles malformed inputs without throwing', () => {
    resetDuplicateRegistry();
    assert.doesNotThrow(() =>
      generateContextualQuestions(
        { gaps: undefined as any },
        { conflicts: undefined as any },
        { items: undefined as any }
      )
    );
  });
});

describe('Phase 4.3 — Client Clarification Workspace: Priority Classification', () => {
  it('classifies critical severity as critical priority', () => {
    assert.equal(classifyQuestionPriority('critical'), 'critical');
  });

  it('classifies high severity as important priority', () => {
    assert.equal(classifyQuestionPriority('high'), 'important');
  });

  it('classifies medium severity as optional priority', () => {
    assert.equal(classifyQuestionPriority('medium'), 'optional');
  });

  it('classifies low severity as optional priority', () => {
    assert.equal(classifyQuestionPriority('low'), 'optional');
  });

  it('sorts questions by priority then severity', () => {
    resetDuplicateRegistry();
    const questions = generateContextualQuestions(
      createDummyGapSummary(),
      createDummyConflictSummary(),
      createDummyScopeSummary()
    );

    // First question should be critical
    assert.equal(questions[0].priority, 'critical');
    // Critical questions come before important
    const criticalCount = questions.filter((q) => q.priority === 'critical').length;
    const importantCount = questions.filter((q) => q.priority === 'important').length;
    if (criticalCount > 0 && importantCount > 0) {
      let lastCriticalIndex = -1;
      for (let i = 0; i < questions.length; i += 1) {
        if (questions[i].priority === 'critical') {
          lastCriticalIndex = i;
        }
      }
      const firstImportantIndex = questions.findIndex((q) => q.priority === 'important');
      assert.ok(lastCriticalIndex < firstImportantIndex);
    }
  });
});

describe('Phase 4.3 — Client Clarification Workspace: Answer Recording & Resolution', () => {
  const baseQuestions: ClarificationQuestion[] = [
    {
      id: 'Q-01',
      sourceEngine: 'gap_radar',
      category: 'DEADLINE GAP',
      question: 'What is the launch date?',
      whyItMatters: 'Planning depends on it.',
      severity: 'critical',
      priority: 'critical',
      resolved: false,
    },
    {
      id: 'Q-02',
      sourceEngine: 'conflict_detector',
      category: 'BUDGET CONFLICT',
      question: 'What is the budget?',
      whyItMatters: 'Financial scoping.',
      severity: 'high',
      priority: 'important',
      resolved: false,
    },
  ];

  it('records a client answer and marks resolved', () => {
    const state = createClarificationWorkspaceState(baseQuestions);
    const next = recordClarificationAnswer(state, 'Q-01', 'Q3 2026', true);

    assert.equal(next.answers['Q-01']?.answer, 'Q3 2026');
    assert.equal(next.answers['Q-01']?.resolved, true);
    assert.ok(next.answers['Q-01']?.answeredAt);
    assert.ok(next.resolvedIds.has('Q-01'));
    assert.equal(next.questions.find((q) => q.id === 'Q-01')?.resolved, true);
    assert.equal(next.questions.find((q) => q.id === 'Q-01')?.answer, 'Q3 2026');
  });

  it('records an answer without resolving', () => {
    const state = createClarificationWorkspaceState(baseQuestions);
    const next = recordClarificationAnswer(state, 'Q-01', 'Tentative date', false);

    assert.equal(next.answers['Q-01']?.answer, 'Tentative date');
    assert.equal(next.answers['Q-01']?.resolved, false);
    assert.ok(!next.resolvedIds.has('Q-01'));
  });

  it('toggles resolved status without answer', () => {
    const state = createClarificationWorkspaceState(baseQuestions);
    const next = toggleClarificationResolved(state, 'Q-01');

    assert.ok(next.resolvedIds.has('Q-01'));
    assert.equal(next.questions.find((q) => q.id === 'Q-01')?.resolved, true);

    const nextAgain = toggleClarificationResolved(next, 'Q-01');
    assert.ok(!nextAgain.resolvedIds.has('Q-01'));
  });

  it('does not invent answers', () => {
    const state = createClarificationWorkspaceState(baseQuestions);
    assert.equal(state.answers['Q-01'], undefined);
    assert.equal(state.resolvedIds.size, 0);
  });

  it('computes clarification summary correctly', () => {
    const state = createClarificationWorkspaceState([
      { ...baseQuestions[0], resolved: true },
      { ...baseQuestions[1], resolved: false },
    ]);
    const summary = computeClarificationSummary(state);

    assert.equal(summary.total, 2);
    assert.equal(summary.resolved, 1);
    assert.equal(summary.unresolved, 1);
    assert.equal(summary.byPriority.critical.total, 1);
    assert.equal(summary.byPriority.critical.resolved, 1);
    assert.equal(summary.byPriority.important.total, 1);
    assert.equal(summary.byPriority.important.resolved, 0);
    assert.equal(summary.unresolvedCritical.length, 0);
  });

  it('identifies unresolved critical questions', () => {
    const state = createClarificationWorkspaceState([
      { ...baseQuestions[0], resolved: false },
      { ...baseQuestions[1], resolved: true },
    ]);
    const summary = computeClarificationSummary(state);

    assert.equal(summary.unresolvedCritical.length, 1);
    assert.equal(summary.unresolvedCritical[0].id, 'Q-01');
  });

  it('handles empty state', () => {
    const state = createClarificationWorkspaceState([]);
    const summary = computeClarificationSummary(state);
    assert.equal(summary.total, 0);
    assert.equal(summary.resolved, 0);
    assert.equal(summary.unresolved, 0);
  });
});
