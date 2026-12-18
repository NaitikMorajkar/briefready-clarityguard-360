import type {
  ExtractedItem,
  SourceType,
  StructuredExtractionResult,
} from '../types/request';
import {
  isConfirmedEvidenceItem,
  getAllExtractedItems,
} from './extractionWorkflow';
import type {
  ScopeDriftChange,
  ScopeDriftChangeType,
  ScopeDriftEngineInput,
  ScopeDriftEvidenceConfidence,
  ScopeDriftEvidenceItem,
  ScopeDriftResult,
  ScopeDriftStatus,
} from '../types/scopeDrift';
import {
  SCOPE_DRIFT_CHANGE_TYPES,
  SCOPE_DRIFT_CHANGE_LABELS,
  SCOPE_DRIFT_STATUSES,
  SCOPE_DRIFT_STATUS_LABELS,
  SCOPE_DRIFT_STATUS_COLORS,
  SCOPE_DRIFT_EVIDENCE_COLORS,
} from '../types/scopeDrift';

const EVIDENCE_INSUFFICIENT_MESSAGE =
  'Impact cannot be determined from the available project information.';

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function extractWords(text: string): Set<string> {
  const norm = normalizeText(text);
  if (norm.length === 0) return new Set();
  return new Set(norm.split(/\s+/).filter((w) => w.length > 2));
}

function textOverlapScore(a: string, b: string): number {
  const aWords = extractWords(a);
  const bWords = extractWords(b);
  if (aWords.size === 0 || bWords.size === 0) return 0;
  let shared = 0;
  for (const word of aWords) {
    if (bWords.has(word)) shared += 1;
  }
  const union = new Set([...aWords, ...bWords]);
  return union.size > 0 ? shared / union.size : 0;
}

/**
 * Extracts significant keyword phrases from a text for matching purposes.
 * Focuses on capitalized words, numbers, and quoted phrases.
 */
function extractKeyTerms(text: string): string[] {
  const terms: string[] = [];
  // Match capitalized words (proper nouns, tech terms) and all-caps acronyms like PDF, Q1, SSO
  const capMatches = text.match(/\b[A-Z][A-Za-z]+\b/g) ?? [];
  for (const m of capMatches) {
    if (m.length > 2) terms.push(m.toLowerCase());
  }
  const numMatches = text.match(/\b\d+(?:\.\d+)?\s*(?:pages|users|days|weeks|months|years|percent|%|k|m|b)\b/gi) ?? [];
  for (const m of numMatches) terms.push(m.toLowerCase());
  const quoteMatches = text.match(/"([^"]+)"/g) ?? [];
  for (const m of quoteMatches) {
    const inner = m.slice(1, -1).trim();
    if (inner.length > 2) terms.push(inner.toLowerCase());
  }
  return [...new Set(terms)];
}

/**
 * Determines if a new client statement references a specific original requirement.
 * Uses verbatim quote matching and source reference anchors as primary evidence.
 * Keyword overlap alone is not sufficient for confirmed drift.
 */
function statementReferencesRequirement(
  statement: string,
  item: ExtractedItem,
  sourceReferences: StructuredExtractionResult['sourceReferences']
): {
  references: boolean;
  verified: boolean;
  reason: string | null;
  confidence: ScopeDriftEvidenceConfidence;
} {
  const statementNorm = normalizeText(statement);
  const itemQuote = item.sourceQuote ?? '';
  const itemDesc = normalizeText(item.description);

  // Verified: the new statement contains the original item's verbatim quote
  if (itemQuote.length > 0 && statementNorm.includes(normalizeText(itemQuote))) {
    return {
      references: true,
      verified: true,
      reason: `New statement contains the original verbatim quotation "${itemQuote}".`,
      confidence: 'high',
    };
  }

  // Verified: both item and statement anchored to same source reference
  const sharedRefs = sourceReferences.filter((ref) => {
    const refItems = ref.itemIds ?? [];
    return refItems.includes(item.id);
  });
  if (sharedRefs.length > 0) {
    const refQuote = sharedRefs[0].quote;
    if (refQuote.length > 0 && statementNorm.includes(normalizeText(refQuote))) {
      return {
        references: true,
        verified: true,
        reason: `New statement contains source reference quotation "${refQuote}" shared with ${item.id}.`,
        confidence: 'high',
      };
    }
  }

  // Unverified: keyword overlap between statement and item description
  const overlap = textOverlapScore(statement, item.description);
  if (overlap >= 0.4) {
    return {
      references: true,
      verified: false,
      reason: `New statement shares ${Math.round(overlap * 100)}% keyword overlap with "${item.description}" but no verified source evidence anchors them together.`,
      confidence: 'medium',
    };
  }

  // Low confidence: some keyword overlap
  if (overlap > 0.2) {
    return {
      references: true,
      verified: false,
      reason: `New statement shares ${Math.round(overlap * 100)}% keyword overlap with "${item.description}". Evidence is limited.`,
      confidence: 'low',
    };
  }

  return {
    references: false,
    verified: false,
    reason: null,
    confidence: 'insufficient',
  };
}

/**
 * Determines if a new client statement indicates a change to an existing requirement's value.
 * Looks for contradictory or different value patterns (numbers, dates, amounts).
 */
function statementIndicatesValueChange(
  statement: string,
  item: ExtractedItem
): { changed: boolean; reason: string | null } {
  const statementNorm = normalizeText(statement);
  const itemQuote = item.sourceQuote ?? '';
  const itemDesc = normalizeText(item.description);

  // Detect "verbatim quote + additional modifiers" pattern
  // e.g., "users must be able to log in with SSO" contains "users must be able to log in" + "with SSO"
  if (itemQuote.length > 0) {
    const itemQuoteNorm = normalizeText(itemQuote);
    if (statementNorm.includes(itemQuoteNorm) && statementNorm.length > itemQuoteNorm.length + 5) {
      const extra = statementNorm.replace(itemQuoteNorm, '').trim();
      const extraWords = extra.split(/\s+/).filter((w) => w.length > 2);
      if (extraWords.length > 0) {
        return {
          changed: true,
          reason: `New statement adds "${extraWords.join(' ')}" to the original "${itemQuote}".`,
        };
      }
    }
  }

  // Extract numbers from both
  const statementNumbers = statement.match(/\b\d+(?:\.\d+)?\b/g) ?? [];
  const itemNumbers = itemQuote.match(/\b\d+(?:\.\d+)?\b/g) ?? [];

  // If both have numbers but they differ, it's a value change
  if (statementNumbers.length > 0 && itemNumbers.length > 0) {
    const statementNums = new Set(statementNumbers);
    const itemNums = new Set(itemNumbers);
    const sharedNums = new Set([...statementNumbers].filter((n) => itemNums.has(n)));
    if (statementNums.size > 0 && sharedNums.size === 0) {
      return {
        changed: true,
        reason: `New statement mentions ${statementNumbers.join(', ')} but original states ${itemNumbers.join(', ')}.`,
      };
    }
  }

  // Check for deadline/date changes
  const dateKeywords = ['q1', 'q2', 'q3', 'q4', '202', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'deadline', 'launch', 'by ', 'before '];
  const hasStatementDate = dateKeywords.some((k) => statementNorm.includes(k));
  const hasItemDate = dateKeywords.some((k) => itemDesc.includes(k) || itemQuote.toLowerCase().includes(k));
  if (hasStatementDate && hasItemDate) {
    const statementDateTerms = statement.match(/\b(q[1-4]|20\d{2}|january|february|march|april|may|june|july|august|september|october|november|december)\b/gi) ?? [];
    const itemDateTerms = (itemQuote + ' ' + itemDesc).match(/\b(q[1-4]|20\d{2}|january|february|march|april|may|june|july|august|september|october|november|december)\b/gi) ?? [];
    const stNorm = new Set(statementDateTerms.map((t) => t.toLowerCase()));
    const itNorm = new Set(itemDateTerms.map((t) => t.toLowerCase()));
    // Check if statement has date terms not in item, OR item has terms not in statement
    const statementOnly = new Set([...stNorm].filter((t) => !itNorm.has(t)));
    const itemOnly = new Set([...itNorm].filter((t) => !stNorm.has(t)));
    if (statementOnly.size > 0 || itemOnly.size > 0) {
      return {
        changed: true,
        reason: `New statement references ${[...statementDateTerms].join(', ')} but original states ${[...itemDateTerms].join(', ')}.`,
      };
    }
  }

  // Check for budget/cost changes
  const budgetKeywords = ['budget', 'cost', 'price', '\$', 'dollar', 'usd', 'eur', 'gbp'];
  const hasStatementBudget = budgetKeywords.some((k) => statementNorm.includes(k));
  const hasItemBudget = budgetKeywords.some((k) => itemDesc.includes(k) || itemQuote.toLowerCase().includes(k));
  if (hasStatementBudget && hasItemBudget) {
    const statementBudgetTerms = statement.match(/\b\d+(?:\.\d+)?\s*(?:k|m|b|usd|eur|gbp|dollars?)\b/gi) ?? [];
    const itemBudgetTerms = itemQuote.match(/\b\d+(?:\.\d+)?\s*(?:k|m|b|usd|eur|gbp|dollars?)\b/gi) ?? [];
    if (statementBudgetTerms.length > 0 && itemBudgetTerms.length > 0) {
      const shared = new Set([...statementBudgetTerms.map((t) => t.toLowerCase())].filter((t) => itemBudgetTerms.map((t2) => t2.toLowerCase()).includes(t)));
      if (shared.size === 0) {
        return {
          changed: true,
          reason: `New statement mentions ${statementBudgetTerms.join(', ')} but original states ${itemBudgetTerms.join(', ')}.`,
        };
      }
    }
  }

  return { changed: false, reason: null };
}

/**
 * Categorizes a new client statement into change types based on keyword analysis.
 */
function categorizeStatement(statement: string): ScopeDriftChangeType[] {
  const statementNorm = normalizeText(statement);
  const types: ScopeDriftChangeType[] = [];

  const deadlineKeywords = ['deadline', 'launch', 'by ', 'before ', 'q1', 'q2', 'q3', 'q4', '202', 'timeline', 'schedule', 'date'];
  const budgetKeywords = ['budget', 'cost', 'price', '\$', 'dollar', 'usd', 'spend', 'afford'];
  const techKeywords = ['tech', 'technology', 'stack', 'framework', 'language', 'database', 'api', 'cloud', 'aws', 'azure', 'react', 'node', 'python', 'java'];
  const respKeywords = ['responsible', 'owner', 'team', 'who will', 'assigned to', 'lead', 'managed by'];
  const acceptKeywords = ['acceptance', 'accept', 'criteria', 'approved by', 'signed off', 'validated by', 'tested by'];
  const deliverableKeywords = ['deliverable', 'deliver', 'pages', 'features', 'modules', 'components'];

  if (deadlineKeywords.some((k) => statementNorm.includes(k))) types.push('changed_deadline');
  if (budgetKeywords.some((k) => statementNorm.includes(k))) types.push('changed_budget');
  if (techKeywords.some((k) => statementNorm.includes(k))) types.push('changed_technical_expectation');
  if (respKeywords.some((k) => statementNorm.includes(k))) types.push('changed_responsibility');
  if (acceptKeywords.some((k) => statementNorm.includes(k))) types.push('changed_acceptance_criterion');
  if (deliverableKeywords.some((k) => statementNorm.includes(k))) types.push('increased_deliverables');

  return types;
}

/**
 * Generates a clarification question for a detected scope drift change.
 */
function generateClarificationQuestion(
  changeType: ScopeDriftChangeType,
  evidence: ScopeDriftEvidenceItem,
  originalValue: string | null,
  newValue: string | null
): string | null {
  const origDesc = originalValue ?? 'the original requirement';
  const newDesc = newValue ?? 'the new request';

  switch (changeType) {
    case 'new_requirement':
      return `How does the new requirement "${newDesc}" interact with existing requirements, and are there any conflicts or dependencies?`;
    case 'removed_requirement':
      return `If "${origDesc}" is removed, which other requirements or deliverables depend on it and would be affected?`;
    case 'modified_requirement':
      return `If "${origDesc}" is changed to "${newDesc}", what specific aspects need to be updated, and what is the rationale?`;
    case 'increased_deliverables':
      return `What is the complete list of deliverables in the new request "${newDesc}", and how do they compare to the original "${origDesc}"?`;
    case 'changed_deadline':
      return `What is the new deadline date "${newDesc}", and which milestones or deliverables must be rescheduled as a result?`;
    case 'changed_budget':
      return `What is the new budget amount "${newDesc}", and which scope items or deliverables need to be adjusted to fit within it?`;
    case 'changed_technical_expectation':
      return `What specific technical requirements "${newDesc}" differ from the original "${origDesc}", and what is the impact on existing work?`;
    case 'changed_responsibility':
      return `Who is responsible for "${newDesc}" in the new request, and how does this differ from the original "${origDesc}"?`;
    case 'changed_acceptance_criterion':
      return `What is the new acceptance criterion "${newDesc}", and how will it be verified against the client brief?`;
    default:
      return null;
  }
}

function generateChangeId(): string {
  return `DRIFT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

export function isValidChangeType(value: string): value is ScopeDriftChangeType {
  return SCOPE_DRIFT_CHANGE_TYPES.includes(value as ScopeDriftChangeType);
}

export function formatChangeTypeLabel(changeType: ScopeDriftChangeType): string {
  return SCOPE_DRIFT_CHANGE_LABELS[changeType];
}

export function formatStatusLabel(status: ScopeDriftStatus): string {
  return SCOPE_DRIFT_STATUS_LABELS[status];
}

export function formatStatusColor(status: ScopeDriftStatus): string {
  return SCOPE_DRIFT_STATUS_COLORS[status];
}

export function formatEvidenceColor(confidence: ScopeDriftEvidenceConfidence): string {
  return SCOPE_DRIFT_EVIDENCE_COLORS[confidence];
}

export function detectScopeDrift(
  input: ScopeDriftEngineInput
): ScopeDriftResult {
  const {
    requestId,
    projectName,
    originalBaselineRequest,
    originalExtraction,
    newClientRequest,
  } = input;

  const changes: ScopeDriftChange[] = [];

  // Empty or whitespace-only new request → no changes
  if (!newClientRequest || !newClientRequest.trim()) {
    return {
      requestId,
      projectName,
      originalBaselineRequest,
      newClientRequest,
      changes: [],
      summary: {
        totalChanges: 0,
        newCount: 0,
        modifiedCount: 0,
        removedCount: 0,
        needsReviewCount: 0,
        acceptedCount: 0,
        rejectedCount: 0,
        clarificationCount: 0,
        hasScopeExpansion: false,
        overallClassification: 'no_drift',
      },
      generatedAt: new Date().toISOString(),
    };
  }

  const newRequestNorm = normalizeText(newClientRequest);
  const newRequestKeyTerms = extractKeyTerms(newClientRequest);

  const originalItems = originalExtraction
    ? getAllExtractedItems(originalExtraction)
    : [];
  const sourceReferences = originalExtraction?.sourceReferences ?? [];

  // Split new request into sentences for analysis
  const newStatements = newClientRequest
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  // Track which original items are referenced in the new request
  const referencedItemIds = new Set<string>();

  // Analyze each original item against new statements
  for (const item of originalItems) {
    const matchingStatements: string[] = [];
    let bestEvidence: ScopeDriftEvidenceItem | null = null;
    let bestConfidence: ScopeDriftEvidenceConfidence = 'insufficient';

    for (const statement of newStatements) {
      const ref = statementReferencesRequirement(
        statement,
        item,
        sourceReferences
      );
      if (ref.references) {
        matchingStatements.push(statement);
        if (
          (ref.confidence === 'high' && bestConfidence !== 'high') ||
          (ref.confidence === 'medium' && bestConfidence === 'insufficient') ||
          (ref.confidence === 'low' && bestConfidence === 'insufficient')
        ) {
          bestConfidence = ref.confidence;
          bestEvidence = {
            originalQuote: item.sourceQuote,
            originalSource: item.sourceType,
            newStatement: statement,
            matchedRequirementId: item.id,
            requirementCategory: item.category,
            verificationStatus: ref.verified ? 'verified' : 'unverified',
            confidence: ref.confidence,
            reasoning: ref.reason ?? 'No specific reasoning available.',
          };
        }
      }
    }

    if (matchingStatements.length > 0) {
      referencedItemIds.add(item.id);

      // Check if any matching statement indicates a value change
      let valueChanged = false;
      let valueChangeReason: string | null = null;
      for (const statement of matchingStatements) {
        const vc = statementIndicatesValueChange(statement, item);
        if (vc.changed) {
          valueChanged = true;
          valueChangeReason = vc.reason;
          break;
        }
      }

      // Only create a change if there's an actual value change OR
      // the reference is weak (low/insufficient confidence, not verbatim).
      // High/medium confidence references without verbatim quotes indicate
      // the same requirement described similarly - not a drift.
      const hasVerbatimReference = matchingStatements.some((s) =>
        item.sourceQuote && normalizeText(s).includes(normalizeText(item.sourceQuote))
      );
      const hasStrongReference =
        bestEvidence?.confidence === 'high' ||
        bestEvidence?.confidence === 'medium' ||
        bestEvidence?.confidence === 'low';

      if (valueChanged || (!hasVerbatimReference && !hasStrongReference)) {
        const evidence = bestEvidence ?? {
          originalQuote: item.sourceQuote,
          originalSource: item.sourceType,
          newStatement: matchingStatements[0],
          matchedRequirementId: item.id,
          requirementCategory: item.category,
          verificationStatus: 'unverified',
          confidence: 'low',
          reasoning: `New request references "${item.description}" but no verified source evidence confirms the relationship.`,
        };

        // Categorize the specific change type from the new statement
        const specificTypes = matchingStatements.flatMap((s) =>
          categorizeStatement(s)
        );
        const changeType: ScopeDriftChangeType =
          specificTypes.length > 0 ? specificTypes[0] : 'modified_requirement';

        changes.push({
          id: generateChangeId(),
          changeType,
          status: 'review',
          originalValue: item.description,
          newValue: matchingStatements.join('; '),
          description: valueChangeReason
            ? `The requirement "${item.id}" (${item.category}) may have changed: ${valueChangeReason}`
            : `The requirement "${item.id}" (${item.category}) is referenced in the new request but no material change is detected.`,
          evidence,
          clarificationQuestion: generateClarificationQuestion(
            changeType,
            evidence,
            item.description,
            matchingStatements.join('; ')
          ),
          linkedImpactScenarioId: null,
          createdAt: new Date().toISOString(),
        });
      }
      // If there's a verbatim reference and no value change, it's the same requirement
      // - no drift detected for this item
    }
  }

  // Detect removed requirements (original items not referenced in new request)
  for (const item of originalItems) {
    if (!referencedItemIds.has(item.id)) {
      const evidence: ScopeDriftEvidenceItem = {
        originalQuote: item.sourceQuote,
        originalSource: item.sourceType,
        newStatement: null,
        matchedRequirementId: item.id,
        requirementCategory: item.category,
        verificationStatus: 'verified',
        confidence: 'high',
        reasoning: `The original requirement "${item.id}" (${item.category}) does not appear in the new client request.`,
      };

      changes.push({
        id: generateChangeId(),
        changeType: 'removed_requirement',
        status: 'review',
        originalValue: item.description,
        newValue: null,
        description: `The requirement "${item.id}" (${item.category}) appears to have been removed from the new request.`,
        evidence,
        clarificationQuestion: generateClarificationQuestion(
          'removed_requirement',
          evidence,
          item.description,
          null
        ),
        linkedImpactScenarioId: null,
        createdAt: new Date().toISOString(),
      });
    }
  }

  // Detect new requirements (key terms in new request not matching any original item)
  const originalKeyTerms = new Set<string>();
  for (const item of originalItems) {
    for (const term of extractKeyTerms(item.description)) {
      originalKeyTerms.add(term);
    }
    if (item.sourceQuote) {
      for (const term of extractKeyTerms(item.sourceQuote)) {
        originalKeyTerms.add(term);
      }
    }
  }

  const newKeyTermsSet = new Set(newRequestKeyTerms);
  const trulyNewTerms = [...newKeyTermsSet].filter(
    (t) => !originalKeyTerms.has(t)
  );

  if (trulyNewTerms.length > 0) {
    // Group new terms into potential new requirements based on statements
    const newRequirementStatements: string[] = [];
    for (const statement of newStatements) {
      const statementTerms = new Set(extractKeyTerms(statement));
      const hasNewTerm = [...statementTerms].some((t) =>
        trulyNewTerms.includes(t)
      );
      const hasOriginalTerm = [...statementTerms].some((t) =>
        originalKeyTerms.has(t)
      );
      // Statement has new terms but no original terms = likely a new requirement
      if (hasNewTerm && !hasOriginalTerm) {
        newRequirementStatements.push(statement);
      }
    }

    if (newRequirementStatements.length > 0) {
      const evidence: ScopeDriftEvidenceItem = {
        originalQuote: null,
        originalSource: null,
        newStatement: newRequirementStatements.join('; '),
        matchedRequirementId: null,
        requirementCategory: null,
        verificationStatus: 'not_applicable',
        confidence: 'medium',
        reasoning: `The new request introduces ${trulyNewTerms.length} term(s) not present in the original baseline: ${trulyNewTerms.slice(0, 5).join(', ')}.`,
      };

      changes.push({
        id: generateChangeId(),
        changeType: 'new_requirement',
        status: 'review',
        originalValue: null,
        newValue: newRequirementStatements.join('; '),
        description: `The new request introduces new requirement(s): ${newRequirementStatements.join('; ')}.`,
        evidence,
        clarificationQuestion: generateClarificationQuestion(
          'new_requirement',
          evidence,
          null,
          newRequirementStatements.join('; ')
        ),
        linkedImpactScenarioId: null,
        createdAt: new Date().toISOString(),
      });
    }
  }

  // Handle case where there's no original extraction at all
  if (originalItems.length === 0 && newClientRequest.trim().length > 0) {
    const evidence: ScopeDriftEvidenceItem = {
      originalQuote: null,
      originalSource: null,
      newStatement: newClientRequest,
      matchedRequirementId: null,
      requirementCategory: null,
      verificationStatus: 'not_applicable',
      confidence: 'insufficient',
      reasoning: 'No original baseline extraction exists to compare against. All new request content is unverified.',
    };

    changes.push({
      id: generateChangeId(),
      changeType: 'new_requirement',
      status: 'review',
      originalValue: null,
      newValue: newClientRequest,
      description: 'No original baseline exists. The entire new request is treated as potential new scope.',
      evidence,
      clarificationQuestion: 'What are the specific requirements, deliverables, and acceptance criteria for this project?',
      linkedImpactScenarioId: null,
      createdAt: new Date().toISOString(),
    });
  }

  // Build summary
  const newCount = changes.filter((c) => c.changeType === 'new_requirement').length;
  const modifiedCount = changes.filter(
    (c) => c.changeType === 'modified_requirement'
  ).length;
  const removedCount = changes.filter(
    (c) => c.changeType === 'removed_requirement'
  ).length;
  const needsReviewCount = changes.filter((c) => c.status === 'review').length;
  const acceptedCount = changes.filter((c) => c.status === 'accepted').length;
  const rejectedCount = changes.filter((c) => c.status === 'rejected').length;
  const clarificationCount = changes.filter(
    (c) => c.status === 'clarification'
  ).length;

  const hasScopeExpansion = newCount > 0 || modifiedCount > 0;

  let overallClassification: ScopeDriftResult['summary']['overallClassification'] =
    'no_drift';
  if (changes.length === 0) {
    overallClassification = 'no_drift';
  } else if (originalItems.length === 0) {
    overallClassification = 'insufficient_evidence';
  } else if (newCount >= 2 || modifiedCount >= 2 || removedCount >= 2) {
    overallClassification = 'significant_drift';
  } else if (newCount === 1 || modifiedCount === 1 || removedCount === 1) {
    overallClassification = 'minor_drift';
  } else {
    overallClassification = 'insufficient_evidence';
  }

  const summary: ScopeDriftResult['summary'] = {
    totalChanges: changes.length,
    newCount,
    modifiedCount,
    removedCount,
    needsReviewCount,
    acceptedCount,
    rejectedCount,
    clarificationCount,
    hasScopeExpansion,
    overallClassification,
  };

  return {
    requestId,
    projectName,
    originalBaselineRequest,
    newClientRequest,
    changes,
    summary,
    generatedAt: new Date().toISOString(),
  };
}

export function applyScopeDriftDecision(
  result: ScopeDriftResult,
  decision: { changeId: string; status: ScopeDriftStatus }
): ScopeDriftResult {
  const next = { ...result };
  next.changes = result.changes.map((c) =>
    c.id === decision.changeId ? { ...c, status: decision.status } : c
  );

  // Recompute summary
  const needsReviewCount = next.changes.filter((c) => c.status === 'review')
    .length;
  const acceptedCount = next.changes.filter((c) => c.status === 'accepted')
    .length;
  const rejectedCount = next.changes.filter((c) => c.status === 'rejected')
    .length;
  const clarificationCount = next.changes.filter(
    (c) => c.status === 'clarification'
  ).length;

  next.summary = {
    ...next.summary,
    needsReviewCount,
    acceptedCount,
    rejectedCount,
    clarificationCount,
  };

  return next;
}

export { detectScopeDrift as default };
