import type {
  ExtractedItem,
  SourceType,
  StructuredExtractionResult,
} from '../types/request';

export interface EvidenceSourceContext {
  originalRequest: string;
  additionalContext?: string;
}

export interface QuoteVerificationResult {
  itemId: string;
  itemCategory: string;
  epistemicStatus: 'explicit' | 'inferred';
  sourceType: SourceType | null;
  sourceQuote: string | null;
  position: number | null;
  match: 'exact' | 'not-found' | 'wrong-source' | 'not-applicable';
  valid: boolean;
  errorCode:
    | 'MISSING_EXPLICIT_QUOTATION'
    | 'INCOMPLETE_SOURCE_PAIR'
    | 'QUOTE_NOT_FOUND_IN_SOURCE'
    | 'QUOTE_IN_WRONG_SOURCE'
    | 'ADDITIONAL_CONTEXT_UNAVAILABLE'
    | null;
  message: string;
}

export interface SourceReferenceValidation {
  referenceId: string;
  valid: boolean;
  matchedItemIds: string[];
  unmatchedItemIds: string[];
  errorCode: string | null;
  message: string;
}

export interface EvidenceMap {
  items: QuoteVerificationResult[];
  sourceReferences: SourceReferenceValidation[];
  totalItems: number;
  verifiedCount: number;
  unconfirmedCount: number;
  confirmedCount: number;
}

/**
 * Returns the raw source text declared by the item's sourceType.
 * Falls back to empty string when no source is declared or available.
 */
export function getDeclaredSourceText(
  item: ExtractedItem,
  sources: EvidenceSourceContext
): string {
  if (item.sourceType === 'original_request') {
    return sources.originalRequest;
  }
  if (item.sourceType === 'additional_context') {
    return sources.additionalContext ?? '';
  }
  return '';
}

/**
 * Verifies a single extracted item's source quote against the declared
 * source container using an exact substring match (indexOf).
 *
 * Mirrors the backend evidence verification rules:
 * - explicit items require non-empty quote + sourceType
 * - inferred items may omit both, or provide both
 * - half-populated pairs are rejected
 * - wrong-source and not-found cases are detected
 */
export function verifyQuoteInContext(
  item: ExtractedItem,
  sources: EvidenceSourceContext
): QuoteVerificationResult {
  const { epistemicStatus, sourceQuote, sourceType, id, category } = item;

  // --- Inferred items -----------------------------------------------------
  if (epistemicStatus === 'inferred') {
    if (sourceQuote === null && sourceType === null) {
      return {
        itemId: id,
        itemCategory: category,
        epistemicStatus,
        sourceType: null,
        sourceQuote: null,
        position: null,
        match: 'not-applicable',
        valid: true,
        errorCode: null,
        message: 'Inferred item with no source quotation.',
      };
    }

    if (sourceQuote !== null && sourceType !== null) {
      const sourceText = getDeclaredSourceText(item, sources);
      const position = sourceText.indexOf(sourceQuote);

      if (position === -1) {
        const otherSource =
          sourceType === 'original_request'
            ? sources.additionalContext ?? ''
            : sources.originalRequest;

        if (otherSource.includes(sourceQuote)) {
          return {
            itemId: id,
            itemCategory: category,
            epistemicStatus,
            sourceType,
            sourceQuote,
            position: null,
            match: 'wrong-source',
            valid: false,
            errorCode: 'QUOTE_IN_WRONG_SOURCE',
            message: `Quotation declared as "${sourceType}" was only found in the other source container.`,
          };
        }

        return {
          itemId: id,
          itemCategory: category,
          epistemicStatus,
          sourceType,
          sourceQuote,
          position: null,
          match: 'not-found',
          valid: false,
          errorCode: 'QUOTE_NOT_FOUND_IN_SOURCE',
          message: `Quotation is not an exact substring of the declared ${sourceType} source.`,
        };
      }

      return {
        itemId: id,
        itemCategory: category,
        epistemicStatus,
        sourceType,
        sourceQuote,
        position,
        match: 'exact',
        valid: true,
        errorCode: null,
        message: 'Verbatim match verified.',
      };
    }

    // Half-populated pair (quote xor sourceType)
    return {
      itemId: id,
      itemCategory: category,
      epistemicStatus,
      sourceType,
      sourceQuote,
      position: null,
      match: 'not-applicable',
      valid: false,
      errorCode: 'INCOMPLETE_SOURCE_PAIR',
      message: 'Item must provide both sourceQuote and sourceType, or set both to null.',
    };
  }

  // --- Explicit items -----------------------------------------------------
  if (sourceQuote === null || sourceQuote.trim() === '') {
    return {
      itemId: id,
      itemCategory: category,
      epistemicStatus,
      sourceType,
      sourceQuote: null,
      position: null,
      match: 'not-applicable',
      valid: false,
      errorCode: 'MISSING_EXPLICIT_QUOTATION',
      message: `Explicit item "${id}" must include a non-empty supporting quotation.`,
    };
  }

  if (sourceType === null) {
    return {
      itemId: id,
      itemCategory: category,
      epistemicStatus,
      sourceType: null,
      sourceQuote,
      position: null,
      match: 'not-applicable',
      valid: false,
      errorCode: 'INCOMPLETE_SOURCE_PAIR',
      message: `Explicit item "${id}" must declare a valid sourceType.`,
    };
  }

  const sourceText = getDeclaredSourceText(item, sources);
  const position = sourceText.indexOf(sourceQuote);

  if (position === -1) {
    const otherSource =
      sourceType === 'original_request'
        ? sources.additionalContext ?? ''
        : sources.originalRequest;

    if (otherSource.includes(sourceQuote)) {
      return {
        itemId: id,
        itemCategory: category,
        epistemicStatus,
        sourceType,
        sourceQuote,
        position: null,
        match: 'wrong-source',
        valid: false,
        errorCode: 'QUOTE_IN_WRONG_SOURCE',
        message: `Quotation declared as "${sourceType}" was only found in the other source container.`,
      };
    }

    return {
      itemId: id,
      itemCategory: category,
      epistemicStatus,
      sourceType,
      sourceQuote,
      position: null,
      match: 'not-found',
      valid: false,
      errorCode: 'QUOTE_NOT_FOUND_IN_SOURCE',
      message: `Quotation is not an exact substring of the declared ${sourceType} source.`,
    };
  }

  return {
    itemId: id,
    itemCategory: category,
    epistemicStatus,
    sourceType,
    sourceQuote,
    position,
    match: 'exact',
    valid: true,
    errorCode: null,
    message: 'Verbatim match verified.',
  };
}

/**
 * Collects every extracted item across all six categories in a stable order.
 */
export function getAllExtractionItems(
  extraction: StructuredExtractionResult
): ExtractedItem[] {
  return [
    ...extraction.functionalRequirements,
    ...extraction.nonFunctionalRequirements,
    ...extraction.deliverables,
    ...extraction.constraints,
    ...extraction.ambiguousStatements,
    ...extraction.missingInformation,
  ];
}

/**
 * Returns the set of every item ID present in the extraction.
 */
export function getAllItemIds(
  extraction: StructuredExtractionResult
): Set<string> {
  return new Set(getAllExtractionItems(extraction).map((item) => item.id));
}

/**
 * Returns the first item that qualifies as confirmed evidence
 * (explicit + non-empty quote + non-null sourceType).
 * Used to drive the Evidence Trace tab without hardcoding a category.
 */
export function getFirstConfirmedItem(
  extraction: StructuredExtractionResult
): ExtractedItem | null {
  for (const item of getAllExtractionItems(extraction)) {
    if (
      item.epistemicStatus === 'explicit' &&
      item.sourceQuote !== null &&
      item.sourceQuote.trim().length > 0 &&
      item.sourceType !== null
    ) {
      return item;
    }
  }
  return null;
}

/**
 * Cross-validates each sourceReference's itemIds against the actual
 * item IDs present in the extraction. Reports unmatched IDs.
 */
export function validateSourceReferences(
  extraction: StructuredExtractionResult
): SourceReferenceValidation[] {
  const allItemIds = getAllItemIds(extraction);
  const results: SourceReferenceValidation[] = [];

  for (const ref of extraction.sourceReferences) {
    const matched: string[] = [];
    const unmatched: string[] = [];

    for (const itemId of ref.itemIds ?? []) {
      if (allItemIds.has(itemId)) {
        matched.push(itemId);
      } else {
        unmatched.push(itemId);
      }
    }

    const valid = unmatched.length === 0 && matched.length > 0;
    results.push({
      referenceId: ref.id,
      valid,
      matchedItemIds: matched,
      unmatchedItemIds: unmatched,
      errorCode: unmatched.length > 0 ? 'UNMATCHED_ITEM_ID' : null,
      message: unmatched.length > 0
        ? `Source reference "${ref.id}" references ${unmatched.length} item(s) that do not exist in the extraction.`
        : matched.length === 0
          ? `Source reference "${ref.id}" references no items.`
          : 'Source reference validated.',
    });
  }

  return results;
}

/**
 * Builds a complete evidence map: verifies every item's quote position,
 * cross-validates all source references, and aggregates counts.
 */
export function buildEvidenceMap(
  extraction: StructuredExtractionResult,
  sources: EvidenceSourceContext
): EvidenceMap {
  const items = getAllExtractionItems(extraction);
  const itemResults = items.map((item) => verifyQuoteInContext(item, sources));
  const referenceResults = validateSourceReferences(extraction);

  const confirmedCount = itemResults.filter(
    (r) => r.valid && r.match === 'exact'
  ).length;
  const unconfirmedCount = itemResults.filter((r) => !r.valid).length;
  const inferredCount = itemResults.filter(
    (r) => r.epistemicStatus === 'inferred' && r.valid
  ).length;

  return {
    items: itemResults,
    sourceReferences: referenceResults,
    totalItems: items.length,
    verifiedCount: confirmedCount,
    unconfirmedCount,
    confirmedCount,
  };
}

/**
 * Scores an item's evidence strength from 0 to 100 based on
 * epistemic status, quote presence, source declaration, and confidence.
 */
export function scoreEvidenceStrength(item: ExtractedItem): number {
  let score = 0;
  if (item.epistemicStatus === 'explicit') score += 40;
  if (item.sourceQuote && item.sourceQuote.trim().length > 0) score += 30;
  if (item.sourceType !== null) score += 20;
  if (item.confidence === 'high') score += 10;
  return Math.min(100, score);
}
