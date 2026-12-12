import type {
  ConflictDetectorSummary,
  ConflictSeverity,
  DetectedConflict,
} from '../types/conflictDetector';
import type { StructuredExtractionResult } from '../types/request';

function extractSentences(text: string): string[] {
  return text
    .split(/(?<=[.?!])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 5);
}

export function detectProjectConflicts(
  extraction: StructuredExtractionResult,
  originalRequest: string,
  additionalContext?: string
): ConflictDetectorSummary {
  const combinedText = `${originalRequest}\n${additionalContext ?? ''}`;
  const sentences = extractSentences(combinedText);
  const conflicts: DetectedConflict[] = [];
  let conflictCounter = 1;

  // 1. Timeline Conflicts Detection
  const timelineMatches: { text: string; term: string }[] = [];
  const timelineKeywords = ['q1', 'q2', 'q3', 'q4', '2025', '2026', '2027', 'week', 'month', 'day', 'urgent', 'asap'];

  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();
    for (const kw of timelineKeywords) {
      if (lower.includes(kw)) {
        timelineMatches.push({ text: sentence, term: kw });
        break;
      }
    }
  }

  if (timelineMatches.length >= 2) {
    // Check if they mention conflicting dates/periods
    const first = timelineMatches[0];
    const second = timelineMatches[timelineMatches.length - 1];
    if (first.text !== second.text && first.term !== second.term) {
      conflicts.push({
        id: `CONF-${String(conflictCounter++).padStart(2, '0')}`,
        category: 'timeline',
        severity: 'critical',
        title: 'Contradictory Timeline & Delivery Schedule',
        firstStatement: first.text,
        secondStatement: second.text,
        sourceReferences: ['original_request', 'additional_context'],
        explanation: `The brief mentions multiple conflicting timeframes ("${first.term}" versus "${second.term}"), which creates scheduling ambiguity.`,
        potentialImpact: 'Resource planning and team allocation will conflict, risking missed deadlines or rushed development.',
        clarificationQuestion: 'Which exact deadline or delivery timeframe takes precedence for this release?',
      });
    }
  }

  // 2. Budget Conflicts Detection
  const budgetMatches: string[] = [];
  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();
    if (lower.includes('$') || lower.includes('budget') || lower.includes('cost') || lower.includes('usd')) {
      budgetMatches.push(sentence);
    }
  }

  if (budgetMatches.length >= 2) {
    conflicts.push({
      id: `CONF-${String(conflictCounter++).padStart(2, '0')}`,
      category: 'budget',
      severity: 'critical',
      title: 'Conflicting Budget or Financial Constraints',
      firstStatement: budgetMatches[0],
      secondStatement: budgetMatches[1],
      sourceReferences: ['original_request', 'additional_context'],
      explanation: 'Contradictory budget figures make financial scoping and resource planning infeasible.',
      potentialImpact: 'Project execution could halt if actual expenses exceed the unverified lower financial limit.',
      clarificationQuestion: 'What is the exact approved budget limit for the project scope?',
    });
  }

  // 3. Scope Conflicts Detection
  const scopeMatches: { text: string; type: 'include' | 'exclude' }[] = [];
  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();
    if (lower.includes('must include') || lower.includes('required') || lower.includes('shall')) {
      scopeMatches.push({ text: sentence, type: 'include' });
    } else if (lower.includes('out of scope') || lower.includes('exclude') || lower.includes('no need') || lower.includes('not required')) {
      scopeMatches.push({ text: sentence, type: 'exclude' });
    }
  }

  if (scopeMatches.length >= 2) {
    const incl = scopeMatches.find((s) => s.type === 'include');
    const excl = scopeMatches.find((s) => s.type === 'exclude');
    if (incl && excl) {
      conflicts.push({
        id: `CONF-${String(conflictCounter++).padStart(2, '0')}`,
        category: 'scope',
        severity: 'high',
        title: 'Scope Contradiction: Included vs Excluded Features',
        firstStatement: incl.text,
        secondStatement: excl.text,
        sourceReferences: ['original_request', 'additional_context'],
        explanation: 'The brief simultaneously mandates a requirement while declaring it out of scope.',
        potentialImpact: 'Development team will experience conflicting requirements, leading to rework and confusion.',
        clarificationQuestion: 'Should this feature be included in the v1 scope or excluded?',
      });
    }
  }

  // 4. Technical Conflicts Detection
  const techKeywords = ['python', 'node', 'react', 'angular', 'vue', 'java', 'aws', 'azure', 'postgres', 'mongodb', 'mysql', 'sql'];
  const foundTech: { text: string; tech: string }[] = [];
  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();
    for (const tk of techKeywords) {
      if (lower.includes(tk)) {
        foundTech.push({ text: sentence, tech: tk });
        break;
      }
    }
  }

  if (foundTech.length >= 2 && foundTech[0].tech !== foundTech[foundTech.length - 1].tech) {
    conflicts.push({
      id: `CONF-${String(conflictCounter++).padStart(2, '0')}`,
      category: 'technical',
      severity: 'medium',
      title: 'Incompatible Technical Stack Preferences',
      firstStatement: foundTech[0].text,
      secondStatement: foundTech[foundTech.length - 1].text,
      sourceReferences: ['original_request', 'additional_context'],
      explanation: `References to both "${foundTech[0].tech}" and "${foundTech[foundTech.length - 1].tech}" suggest conflicting architecture requirements.`,
      potentialImpact: 'Architecture design will face integration disagreements and potential tech debt.',
      clarificationQuestion: 'Which primary technology stack is mandated for backend and frontend development?',
    });
  }

  // 5. Deliverable Conflicts Detection
  const deliverableMatches: string[] = [];
  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();
    if (lower.includes('csv') || lower.includes('pdf') || lower.includes('excel') || lower.includes('source code') || lower.includes('hosted')) {
      deliverableMatches.push(sentence);
    }
  }

  if (deliverableMatches.length >= 2 && deliverableMatches[0] !== deliverableMatches[deliverableMatches.length - 1]) {
    conflicts.push({
      id: `CONF-${String(conflictCounter++).padStart(2, '0')}`,
      category: 'deliverable',
      severity: 'low',
      title: 'Conflicting Output Formats or Deliverable Expectations',
      firstStatement: deliverableMatches[0],
      secondStatement: deliverableMatches[deliverableMatches.length - 1],
      sourceReferences: ['original_request', 'additional_context'],
      explanation: 'Conflicting deliverable expectations can cause format mismatches during export/reporting generation.',
      potentialImpact: 'Additional time required to implement multiple export formats.',
      clarificationQuestion: 'What are the required deliverable output formats for client handoff?',
    });
  }

  const criticalCount = conflicts.filter((c) => c.severity === 'critical').length;
  const highCount = conflicts.filter((c) => c.severity === 'high').length;
  const mediumCount = conflicts.filter((c) => c.severity === 'medium').length;
  const lowCount = conflicts.filter((c) => c.severity === 'low').length;

  return {
    totalConflicts: conflicts.length,
    criticalCount,
    highCount,
    mediumCount,
    lowCount,
    conflicts,
  };
}
