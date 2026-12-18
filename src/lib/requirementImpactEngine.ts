import type { DetectedConflict } from '../types/conflictDetector';
import type { DetectedGap } from '../types/gapRadar';
import type { ScopeItem } from '../types/scopeGuard';
import type {
  ChangeProposal,
  ChangeType,
  ImpactAnalysisResult,
  ImpactCategory,
  ImpactEvidence,
  RequirementImpactEngineInput,
  ScenarioChange,
} from '../types/requirementImpact';
import type {
  ExtractedItem,
  SourceType,
  StructuredExtractionResult,
} from '../types/request';
import {
  findItemById,
  formatImpactCategoryColor,
  formatImpactCategoryLabel,
  formatChangeTypeLabel,
  getAllExtractionItemsByCategory,
  isValidChangeType,
} from '../types/requirementImpact';
import {
  isConfirmedEvidenceItem,
  getAllExtractedItems,
} from './extractionWorkflow';
import { verifyQuoteInContext } from './evidenceTrace';

const EVIDENCE_INSUFFICIENT_MESSAGE =
  'Impact cannot be determined from the available project information.';

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function textOverlapScore(a: string, b: string): number {
  const aNorm = normalizeText(a);
  const bNorm = normalizeText(b);
  if (aNorm.length === 0 || bNorm.length === 0) {
    return 0;
  }
  const aWords = new Set(aNorm.split(/\s+/));
  const bWords = new Set(bNorm.split(/\s+/));
  let shared = 0;
  for (const word of aWords) {
    if (bWords.has(word)) {
      shared += 1;
    }
  }
  const union = new Set([...aWords, ...bWords]);
  return union.size > 0 ? shared / union.size : 0;
}

/**
 * Determines whether two extracted items share verified source evidence.
 * A relationship is verified only when both items reference the same verbatim
 * source text or the same source reference anchor. Keyword overlap alone is
 * not sufficient proof of dependency.
 */
function itemsShareVerifiedEvidence(
  itemA: ExtractedItem,
  itemB: ExtractedItem,
  sourceReferences: StructuredExtractionResult['sourceReferences']
): { verified: boolean; reason: string | null; sourceType: SourceType | null } {
  const quoteA = itemA.sourceQuote ?? '';
  const quoteB = itemB.sourceQuote ?? '';
  const sourceTypeA = itemA.sourceType;
  const sourceTypeB = itemB.sourceType;

  // Both items quote the exact same verbatim text from the same source container.
  if (
    quoteA.length > 0 &&
    quoteA === quoteB &&
    sourceTypeA !== null &&
    sourceTypeA === sourceTypeB
  ) {
    return {
      verified: true,
      reason: `Both items cite the identical verbatim quotation "${quoteA}" from the ${sourceTypeA} source.`,
      sourceType: sourceTypeA,
    };
  }

  // Both items are referenced by the same source reference anchor.
  const sharedRefs = sourceReferences.filter((ref) => {
    const aRefs = ref.itemIds ?? [];
    const bRefs = ref.itemIds ?? [];
    return aRefs.includes(itemA.id) && bRefs.includes(itemB.id);
  });
  if (sharedRefs.length > 0) {
    const refIds = sharedRefs.map((r) => r.id).join(', ');
    return {
      verified: true,
      reason: `Both items are anchored to the same source reference(s): ${refIds}.`,
      sourceType: sharedRefs[0].sourceType,
    };
  }

  // One item's verbatim quotation is contained verbatim within the other's
  // quotation, and both declare the same source container.
  if (
    quoteA.length > 0 &&
    quoteB.length > 0 &&
    sourceTypeA !== null &&
    sourceTypeA === sourceTypeB &&
    (quoteA.includes(quoteB) || quoteB.includes(quoteA))
  ) {
    const shorter = quoteA.length <= quoteB.length ? quoteA : quoteB;
    const longer = quoteA.length > quoteB.length ? quoteA : quoteB;
    return {
      verified: true,
      reason: `The quotation "${shorter}" is contained verbatim within "${longer}" from the ${sourceTypeA} source.`,
      sourceType: sourceTypeA,
    };
  }

  // Unverified: keyword/textual overlap only, no concrete evidence anchor.
  const overlap = textOverlapScore(itemA.description, itemB.description);
  if (overlap > 0.3) {
    return {
      verified: false,
      reason: `Descriptions share textual similarity (${Math.round(
        overlap * 100
      )}% word overlap) but no verified source evidence anchors them together.`,
      sourceType: null,
    };
  }

  return { verified: false, reason: null, sourceType: null };
}

/**
 * Finds requirements related to the target item using verified evidence only.
 */
function findRelatedRequirements(
  target: ExtractedItem,
  extraction: StructuredExtractionResult
): Array<{
  item: ExtractedItem;
  verified: boolean;
  reason: string | null;
  sourceType: SourceType | null;
}> {
  const allItems = getAllExtractedItems(extraction).filter(
    (item) => item.id !== target.id
  );
  const sourceReferences = extraction.sourceReferences;

  const related: Array<{
    item: ExtractedItem;
    verified: boolean;
    reason: string | null;
    sourceType: SourceType | null;
  }> = [];

  for (const other of allItems) {
    const evidence = itemsShareVerifiedEvidence(target, other, sourceReferences);
    related.push({
      item: other,
      verified: evidence.verified,
      reason: evidence.reason,
      sourceType: evidence.sourceType,
    });
  }

  // Sort: verified relationships first, then by item ID for stable output.
  related.sort((a, b) => {
    if (a.verified === b.verified) {
      return a.item.id.localeCompare(b.item.id);
    }
    return a.verified ? -1 : 1;
  });

  return related;
}

/**
 * Finds deliverables that may be affected by a change to the target item.
 * A deliverable is affected only when there is verified evidence linking it
 * to the target item.
 */
function findAffectedDeliverables(
  target: ExtractedItem,
  extraction: StructuredExtractionResult
): ExtractedItem[] {
  const related = findRelatedRequirements(target, extraction);
  const verifiedRelated = related.filter((r) => r.verified);
  const relatedIds = new Set(verifiedRelated.map((r) => r.item.id));

  const affected: ExtractedItem[] = [];
  for (const deliverable of extraction.deliverables) {
    if (relatedIds.has(deliverable.id)) {
      affected.push(deliverable);
      continue;
    }
    // Check if the deliverable directly references the target item.
    const evidence = itemsShareVerifiedEvidence(
      target,
      deliverable,
      extraction.sourceReferences
    );
    if (evidence.verified) {
      affected.push(deliverable);
    }
  }

  return affected;
}

/**
 * Cross-references existing conflicts that mention the target item's
 * description or verbatim quotation.
 */
function findReferencedConflicts(
  target: ExtractedItem,
  conflicts: DetectedConflict[] | undefined
): DetectedConflict[] {
  if (!conflicts || conflicts.length === 0) {
    return [];
  }

  const targetQuote = normalizeText(target.sourceQuote ?? '');
  const targetDesc = normalizeText(target.description);

  return conflicts.filter((conflict) => {
    const firstNorm = normalizeText(conflict.firstStatement);
    const secondNorm = normalizeText(conflict.secondStatement);
    const titleNorm = normalizeText(conflict.title);
    const explanationNorm = normalizeText(conflict.explanation);

    const combined = `${firstNorm} ${secondNorm} ${titleNorm} ${explanationNorm}`;

    // Verified conflict reference: the target's verbatim quote appears in the conflict.
    if (targetQuote.length > 0 && combined.includes(targetQuote)) {
      return true;
    }

    // The target's description appears verbatim in the conflict.
    if (targetDesc.length > 0 && combined.includes(targetDesc)) {
      return true;
    }

    return false;
  });
}

/**
 * Cross-references existing gaps that relate to the target item's category
 * or description using verified text overlap.
 */
function findReferencedGaps(
  target: ExtractedItem,
  gaps: DetectedGap[] | undefined
): DetectedGap[] {
  if (!gaps || gaps.length === 0) {
    return [];
  }

  const targetQuote = normalizeText(target.sourceQuote ?? '');
  const targetDesc = normalizeText(target.description);

  return gaps.filter((gap) => {
    const descNorm = normalizeText(gap.description);
    const titleNorm = normalizeText(gap.title);
    const rationaleNorm = normalizeText(gap.impactRationale);
    const combined = `${descNorm} ${titleNorm} ${rationaleNorm}`;

    if (targetQuote.length > 0 && combined.includes(targetQuote)) {
      return true;
    }

    if (targetDesc.length > 0 && combined.includes(targetDesc)) {
      return true;
    }

    return false;
  });
}

/**
 * Cross-references scope items that mention the target item.
 */
function findReferencedScopeItems(
  target: ExtractedItem,
  scopeItems: ScopeItem[] | undefined
): ScopeItem[] {
  if (!scopeItems || scopeItems.length === 0) {
    return [];
  }

  const targetQuote = normalizeText(target.sourceQuote ?? '');
  const targetDesc = normalizeText(target.description);

  return scopeItems.filter((item) => {
    const descNorm = normalizeText(item.description);
    const titleNorm = normalizeText(item.title);
    const explanationNorm = normalizeText(item.explanation);
    const combined = `${descNorm} ${titleNorm} ${explanationNorm}`;

    if (targetQuote.length > 0 && combined.includes(targetQuote)) {
      return true;
    }

    if (targetDesc.length > 0 && combined.includes(targetDesc)) {
      return true;
    }

    return false;
  });
}

/**
 * Classifies the impact category deterministically based on verified evidence.
 * Never assigns HIGH merely because of keyword overlap or AI risk assessment.
 */
function classifyImpact(
  evidence: {
    verifiedRelatedCount: number;
    affectedDeliverablesCount: number;
    referencedConflictsCount: number;
    referencedGapsCount: number;
    referencedScopeItemsCount: number;
    targetIsConfirmed: boolean;
    affectsConstraintOrDeadlineOrBudget: boolean;
  }
): ImpactCategory {
  const {
    verifiedRelatedCount,
    affectedDeliverablesCount,
    referencedConflictsCount,
    referencedGapsCount,
    referencedScopeItemsCount,
    targetIsConfirmed,
    affectsConstraintOrDeadlineOrBudget,
  } = evidence;

  const totalVerifiedImpacts =
    verifiedRelatedCount +
    affectedDeliverablesCount +
    referencedConflictsCount +
    referencedGapsCount +
    referencedScopeItemsCount;

  // HIGH: affects a confirmed constraint/deadline/budget, or multiple verified impacts.
  if (
    affectsConstraintOrDeadlineOrBudget &&
    targetIsConfirmed
  ) {
    return 'HIGH';
  }
  if (totalVerifiedImpacts >= 2) {
    return 'HIGH';
  }

  // MEDIUM: exactly one verified related item or deliverable affected.
  if (totalVerifiedImpacts === 1) {
    return 'MEDIUM';
  }

  // LOW: only the changed item itself, no verified relationships.
  if (totalVerifiedImpacts === 0 && targetIsConfirmed) {
    return 'LOW';
  }

  // UNKNOWN: insufficient evidence to determine impact.
  return 'UNKNOWN';
}

/**
 * Generates a clarification question when a genuine information gap exists.
 */
function generateClarificationQuestion(
  changeType: ChangeType,
  target: ExtractedItem | null,
  proposedChange: string,
  evidenceSource: SourceType | null
): string | null {
  const changeLabel = formatChangeTypeLabel(changeType);

  switch (changeType) {
    case 'modify_requirement':
      if (target && target.sourceQuote) {
        return `If "${target.description}" is changed to "${proposedChange}", which dependent requirements or deliverables need to be updated to stay consistent?`;
      }
      return `What specific changes should be made to "${target?.description ?? 'this requirement'}", and what is the rationale?`;

    case 'remove_requirement':
      if (target) {
        return `If "${target.description}" is removed, which other requirements or deliverables depend on it and would be affected?`;
      }
      return 'Which requirements or deliverables depend on the item being removed?';

    case 'add_requirement':
      return `How does the new requirement "${proposedChange}" interact with existing requirements, and are there any conflicts or dependencies?`;

    case 'change_deadline':
      return `What is the new deadline date, and which milestones or deliverables must be rescheduled as a result?`;

    case 'change_budget':
      return `What is the new budget amount, and which scope items or deliverables need to be adjusted to fit within it?`;

    case 'change_deliverable':
      return `What is the new deliverable specification, and which requirements depend on this deliverable for acceptance?`;

    case 'change_acceptance_criterion':
      return `What is the new acceptance criterion, and how will it be verified against the client brief?`;

    default:
      return null;
  }
}

function buildSummary(
  impacts: ImpactEvidence[],
  overallCategory: ImpactCategory,
  changeType: ChangeType
): string {
  const verifiedImpacts = impacts.filter(
    (imp) => imp.verificationStatus === 'verified'
  );
  const unverifiedImpacts = impacts.filter(
    (imp) => imp.verificationStatus === 'unverified'
  );

  const verifiedCount = verifiedImpacts.length;
  const unverifiedCount = unverifiedImpacts.length;

  if (impacts.length === 0) {
    return `No verifiable impacts detected for the proposed ${formatChangeTypeLabel(changeType).toLowerCase()}. ${EVIDENCE_INSUFFICIENT_MESSAGE}`;
  }

  const parts: string[] = [];
  parts.push(
    `Overall impact classification: ${formatImpactCategoryLabel(overallCategory)}.`
  );

  if (verifiedCount > 0) {
    parts.push(
      `${verifiedCount} verified relationship(s) identified with supporting evidence.`
    );
  }

  if (unverifiedCount > 0) {
    parts.push(
      `${unverifiedCount} relationship(s) flagged as unverified — keyword similarity only, no confirmed source evidence.`
    );
  }

  if (overallCategory === 'UNKNOWN') {
    parts.push(EVIDENCE_INSUFFICIENT_MESSAGE);
  }

  return parts.join(' ');
}

export function analyzeRequirementImpact(
  input: RequirementImpactEngineInput,
  proposal: ChangeProposal
): ImpactAnalysisResult {
  if (!isValidChangeType(proposal.changeType)) {
    throw new Error(`Invalid change type: ${proposal.changeType}`);
  }

  const { extraction, originalRequest, additionalContext } = input;
  const conflictSummary = input.conflictSummary ?? { conflicts: [] };
  const gapSummary = input.gapSummary ?? { gaps: [] };
  const scopeSummary = input.scopeSummary ?? { items: [] };

  const target =
    proposal.requirementId !== null
      ? findItemById(extraction, proposal.requirementId)
      : null;

  const sources = {
    originalRequest,
    additionalContext: additionalContext ?? '',
  };

  const impacts: ImpactEvidence[] = [];

  // --- Handle each change type deterministically ---

  if (proposal.changeType === 'modify_requirement' || proposal.changeType === 'remove_requirement') {
    if (!target) {
      impacts.push({
        changeType: proposal.changeType,
        originalRequirement: null,
        proposedChange: proposal.proposedValue,
        relatedRequirement: null,
        relationshipReason: null,
        evidenceSource: null,
        verificationStatus: 'not_applicable',
        impactCategory: 'UNKNOWN',
        reasoning: EVIDENCE_INSUFFICIENT_MESSAGE,
        affectedDeliverables: [],
        referencedConflicts: [],
        referencedGaps: [],
        referencedScopeItems: [],
        clarificationQuestion: generateClarificationQuestion(
          proposal.changeType,
          null,
          proposal.proposedValue,
          null
        ),
      });
    } else {
      const isConfirmed = isConfirmedEvidenceItem(target);
      const evidenceSource = target.sourceType;

      // Find related requirements via verified evidence.
      const related = findRelatedRequirements(target, extraction);
      const verifiedRelated = related.filter((r) => r.verified);
      const unverifiedRelated = related.filter((r) => !r.verified);

      // Find affected deliverables.
      const affectedDeliverables = findAffectedDeliverables(target, extraction);

      // Cross-reference conflicts, gaps, scope items.
      const referencedConflicts = findReferencedConflicts(
        target,
        conflictSummary.conflicts
      );
      const referencedGaps = findReferencedGaps(target, gapSummary.gaps);
      const referencedScopeItems = findReferencedScopeItems(
        target,
        scopeSummary.items
      );

      const totalVerifiedImpacts =
        verifiedRelated.length +
        affectedDeliverables.length +
        referencedConflicts.length +
        referencedGaps.length +
        referencedScopeItems.length;

      const affectsConstraintOrDeadlineOrBudget =
        target.category === 'constraint' ||
        (target.sourceQuote !== null &&
          /deadline|launch|budget|cost|\$|q[1-4]|20\d{2}/i.test(
            target.sourceQuote
          )) ||
        (target.description !== null &&
          /deadline|launch|budget|cost|\$|q[1-4]|20\d{2}/i.test(
            target.description
          ));

      const impactCategory = classifyImpact({
        verifiedRelatedCount: verifiedRelated.length,
        affectedDeliverablesCount: affectedDeliverables.length,
        referencedConflictsCount: referencedConflicts.length,
        referencedGapsCount: referencedGaps.length,
        referencedScopeItemsCount: referencedScopeItems.length,
        targetIsConfirmed: isConfirmed,
        affectsConstraintOrDeadlineOrBudget,
      });

      // Build verified related requirement impacts.
      for (const rel of verifiedRelated) {
        impacts.push({
          changeType: proposal.changeType,
          originalRequirement: target,
          proposedChange: proposal.proposedValue,
          relatedRequirement: rel.item,
          relationshipReason: rel.reason,
          evidenceSource: rel.sourceType ?? target.sourceType,
          verificationStatus: 'verified',
          impactCategory,
          reasoning: `Changing "${target.description}" to "${proposal.proposedValue}" affects "${rel.item.id}" (${rel.item.description}) because: ${rel.reason}`,
          affectedDeliverables,
          referencedConflicts,
          referencedGaps,
          referencedScopeItems,
          clarificationQuestion: generateClarificationQuestion(
            proposal.changeType,
            target,
            proposal.proposedValue,
            rel.sourceType ?? target.sourceType
          ),
        });
      }

      // Build unverified related requirement impacts.
      for (const rel of unverifiedRelated) {
        impacts.push({
          changeType: proposal.changeType,
          originalRequirement: target,
          proposedChange: proposal.proposedValue,
          relatedRequirement: rel.item,
          relationshipReason: rel.reason,
          evidenceSource: null,
          verificationStatus: 'unverified',
          impactCategory: 'UNKNOWN',
          reasoning: `No verified evidence links "${target.description}" to "${rel.item.description}". ${rel.reason ?? 'Textual similarity only.'}`,
          affectedDeliverables,
          referencedConflicts,
          referencedGaps,
          referencedScopeItems,
          clarificationQuestion: generateClarificationQuestion(
            proposal.changeType,
            target,
            proposal.proposedValue,
            null
          ),
        });
      }

      // If no related items at all, record the standalone impact.
      if (verifiedRelated.length === 0 && unverifiedRelated.length === 0) {
        impacts.push({
          changeType: proposal.changeType,
          originalRequirement: target,
          proposedChange: proposal.proposedValue,
          relatedRequirement: null,
          relationshipReason: null,
          evidenceSource: target.sourceType,
          verificationStatus: totalVerifiedImpacts > 0 ? 'verified' : 'not_applicable',
          impactCategory,
          reasoning: totalVerifiedImpacts > 0
            ? `The change affects ${totalVerifiedImpacts} verified project condition(s) but has no directly related requirements.`
            : `No verified relationships found for "${target.description}". ${EVIDENCE_INSUFFICIENT_MESSAGE}`,
          affectedDeliverables,
          referencedConflicts,
          referencedGaps,
          referencedScopeItems,
          clarificationQuestion: generateClarificationQuestion(
            proposal.changeType,
            target,
            proposal.proposedValue,
            target.sourceType
          ),
        });
      }
    }
  } else if (proposal.changeType === 'add_requirement') {
    // For adding a new requirement, check against all existing items for conflicts/overlaps.
    const allItems = getAllExtractedItems(extraction);
    const potentialConflicts: ExtractedItem[] = [];

    for (const item of allItems) {
      const overlap = textOverlapScore(proposal.proposedValue, item.description);
      if (overlap > 0.5) {
        potentialConflicts.push(item);
      }
    }

    const referencedConflicts = findReferencedConflicts(
      { id: 'NEW', category: proposal.category ?? 'functional_requirement', description: proposal.proposedValue, sourceQuote: null, sourceType: null, epistemicStatus: 'inferred', confidence: null } as ExtractedItem,
      conflictSummary.conflicts
    );

    const referencedGaps = findReferencedGaps(
      { id: 'NEW', category: proposal.category ?? 'functional_requirement', description: proposal.proposedValue, sourceQuote: null, sourceType: null, epistemicStatus: 'inferred', confidence: null } as ExtractedItem,
      gapSummary.gaps
    );

    const totalVerifiedImpacts =
      potentialConflicts.length + referencedConflicts.length + referencedGaps.length;

    const impactCategory = totalVerifiedImpacts >= 2 ? 'HIGH' : totalVerifiedImpacts === 1 ? 'MEDIUM' : 'LOW';

    impacts.push({
      changeType: proposal.changeType,
      originalRequirement: null,
      proposedChange: proposal.proposedValue,
      relatedRequirement: potentialConflicts.length > 0 ? potentialConflicts[0] : null,
      relationshipReason:
        potentialConflicts.length > 0
          ? `The proposed requirement "${proposal.proposedValue}" textually overlaps with "${potentialConflicts[0].description}" (no verified source evidence — treat as unverified).`
          : null,
      evidenceSource: null,
      verificationStatus:
        potentialConflicts.length > 0 ? 'unverified' : 'not_applicable',
      impactCategory,
      reasoning: totalVerifiedImpacts > 0
        ? `Adding "${proposal.proposedValue}" may overlap with ${totalVerifiedImpacts} existing item(s), but no verified source evidence confirms a dependency.`
        : `No overlapping requirements detected. The new requirement can be added without verified conflicts. ${EVIDENCE_INSUFFICIENT_MESSAGE}`,
      affectedDeliverables: [],
      referencedConflicts,
      referencedGaps,
      referencedScopeItems: [],
      clarificationQuestion: generateClarificationQuestion(
        proposal.changeType,
        null,
        proposal.proposedValue,
        null
      ),
    });
  } else if (
    proposal.changeType === 'change_deadline' ||
    proposal.changeType === 'change_budget' ||
    proposal.changeType === 'change_deliverable' ||
    proposal.changeType === 'change_acceptance_criterion'
  ) {
    // Find the relevant constraint/deliverable item in the extraction.
    let targetItem: ExtractedItem | null = null;
    let matchReason: string | null = null;

    if (proposal.requirementId !== null) {
      targetItem = findItemById(extraction, proposal.requirementId);
      if (targetItem) {
        matchReason = `Item ${targetItem.id} (${targetItem.category}) identified by ID.`;
      }
    }

    // If no ID match, try to find by category + textual match against proposed value.
    if (!targetItem) {
      const categoryMap = getAllExtractionItemsByCategory(extraction);
      const searchCategory =
        proposal.changeType === 'change_deadline'
          ? 'constraint'
          : proposal.changeType === 'change_budget'
            ? 'constraint'
            : proposal.changeType === 'change_deliverable'
              ? 'deliverable'
              : 'constraint';

      const candidates = categoryMap.get(searchCategory) ?? [];
      for (const candidate of candidates) {
        if (
          candidate.sourceQuote &&
          normalizeText(candidate.sourceQuote) === normalizeText(proposal.originalValue ?? '')
        ) {
          targetItem = candidate;
          matchReason = `Verbatim source-quote match for ${candidate.category} "${candidate.id}".`;
          break;
        }
        if (
          normalizeText(candidate.description) ===
          normalizeText(proposal.originalValue ?? '')
        ) {
          targetItem = candidate;
          matchReason = `Description match for ${candidate.category} "${candidate.id}".`;
          break;
        }
      }
    }

    const isConfirmed = targetItem ? isConfirmedEvidenceItem(targetItem) : false;
    const evidenceSource = targetItem ? targetItem.sourceType : null;

    const referencedConflicts = findReferencedConflicts(
      targetItem ?? ({ id: 'N/A', category: 'constraint', description: '', sourceQuote: null, sourceType: null, epistemicStatus: 'inferred', confidence: null } as ExtractedItem),
      conflictSummary.conflicts
    );
    const referencedGaps = findReferencedGaps(
      targetItem ?? ({ id: 'N/A', category: 'constraint', description: '', sourceQuote: null, sourceType: null, epistemicStatus: 'inferred', confidence: null } as ExtractedItem),
      gapSummary.gaps
    );
    const referencedScopeItems = findReferencedScopeItems(
      targetItem ?? ({ id: 'N/A', category: 'constraint', description: '', sourceQuote: null, sourceType: null, epistemicStatus: 'inferred', confidence: null } as ExtractedItem),
      scopeSummary.items
    );

    const totalVerifiedImpacts =
      referencedConflicts.length + referencedGaps.length + referencedScopeItems.length;

    const affectsConstraintOrDeadlineOrBudget = true; // These change types always affect constraints/budget/deadlines.

    const impactCategory = classifyImpact({
      verifiedRelatedCount: 0,
      affectedDeliverablesCount: 0,
      referencedConflictsCount: referencedConflicts.length,
      referencedGapsCount: referencedGaps.length,
      referencedScopeItemsCount: referencedScopeItems.length,
      targetIsConfirmed: isConfirmed,
      affectsConstraintOrDeadlineOrBudget,
    });

    impacts.push({
      changeType: proposal.changeType,
      originalRequirement: targetItem,
      proposedChange: proposal.proposedValue,
      relatedRequirement: null,
      relationshipReason: matchReason,
      evidenceSource,
      verificationStatus:
        totalVerifiedImpacts > 0 || targetItem ? 'verified' : 'not_applicable',
      impactCategory,
      reasoning: targetItem
        ? totalVerifiedImpacts > 0
          ? `${formatChangeTypeLabel(proposal.changeType)} from "${targetItem.description}" to "${proposal.proposedValue}" affects ${totalVerifiedImpacts} verified project condition(s).`
          : `The change targets "${targetItem.description}" (${targetItem.category}) but no verified downstream conditions are affected. ${EVIDENCE_INSUFFICIENT_MESSAGE}`
        : EVIDENCE_INSUFFICIENT_MESSAGE,
      affectedDeliverables: [],
      referencedConflicts,
      referencedGaps,
      referencedScopeItems,
      clarificationQuestion: generateClarificationQuestion(
        proposal.changeType,
        targetItem,
        proposal.proposedValue,
        evidenceSource
      ),
    });
  }

  // Deduplicate clarification questions across impacts so the same
  // question is not presented multiple times for the same change.
  const seenClarificationQuestions = new Set<string>();
  for (const imp of impacts) {
    if (imp.clarificationQuestion !== null) {
      const normalized = imp.clarificationQuestion
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .replace(/[.!?]+$/, '')
        .trim();
      if (seenClarificationQuestions.has(normalized)) {
        imp.clarificationQuestion = null;
      } else {
        seenClarificationQuestions.add(normalized);
      }
    }
  }

  // Determine overall category: the most severe among all impacts.
  const severityRank: Record<ImpactCategory, number> = {
    UNKNOWN: 0,
    LOW: 1,
    MEDIUM: 2,
    HIGH: 3,
  };

  let overallCategory: ImpactCategory = 'UNKNOWN';
  for (const imp of impacts) {
    if (severityRank[imp.impactCategory] > severityRank[overallCategory]) {
      overallCategory = imp.impactCategory;
    }
  }

  const summary = buildSummary(impacts, overallCategory, proposal.changeType);

  return {
    requestId: extraction.requestId,
    changeType: proposal.changeType,
    impacts,
    overallCategory,
    summary,
    generatedAt: new Date().toISOString(),
  };
}

export function createScenarioChange(
  proposal: ChangeProposal
): ScenarioChange {
  return {
    id: `SC-${Date.now().toString(36).toUpperCase()}`,
    changeType: proposal.changeType,
    requirementId: proposal.requirementId,
    originalValue: proposal.originalValue,
    proposedValue: proposal.proposedValue,
    category: proposal.category,
    description: proposal.description,
  };
}

export function applyScenarioToExtraction(
  extraction: StructuredExtractionResult,
  changes: ScenarioChange[]
): StructuredExtractionResult {
  // Work on a deep copy so the original extraction is never mutated.
  const next: StructuredExtractionResult = JSON.parse(
    JSON.stringify(extraction)
  );

  const categoryMap: Record<string, keyof StructuredExtractionResult> = {
    functional_requirement: 'functionalRequirements',
    non_functional_requirement: 'nonFunctionalRequirements',
    deliverable: 'deliverables',
    constraint: 'constraints',
    ambiguous_statement: 'ambiguousStatements',
    missing_information: 'missingInformation',
  };

  for (const change of changes) {
    if (change.changeType === 'add_requirement' && change.category && change.proposedValue) {
      const arrayKey = categoryMap[change.category];
      if (arrayKey && change.requirementId === null) {
        const newItem: ExtractedItem = {
          id: change.id,
          category: change.category,
          description: change.proposedValue,
          sourceQuote: null,
          sourceType: null,
          epistemicStatus: 'inferred',
          confidence: null,
        };
        (next[arrayKey] as ExtractedItem[]).push(newItem);
      }
    } else if (change.changeType === 'modify_requirement' && change.requirementId && change.proposedValue) {
      for (const arrayKey of Object.values(categoryMap)) {
        const arr = next[arrayKey] as ExtractedItem[];
        const idx = arr.findIndex((item) => item.id === change.requirementId);
        if (idx !== -1) {
          arr[idx] = {
            ...arr[idx],
            description: change.proposedValue,
            epistemicStatus: 'inferred', // Modified items lose confirmed status until re-verified
            sourceQuote: null,
            sourceType: null,
            confidence: null,
          };
          break;
        }
      }
    } else if (change.changeType === 'remove_requirement' && change.requirementId) {
      for (const arrayKey of Object.values(categoryMap)) {
        const arr = next[arrayKey] as ExtractedItem[];
        const filtered = arr.filter((item) => item.id !== change.requirementId);
        if (filtered.length !== arr.length) {
          (next[arrayKey] as unknown as ExtractedItem[]) = filtered;
          break;
        }
      }
    }
    // change_deadline, change_budget, change_deliverable, change_acceptance_criterion
    // are tracked as scenario changes but do not mutate the extraction directly
    // until the user approves; they are captured in the scenario metadata.
  }

  return next;
}

export { analyzeRequirementImpact as default };
