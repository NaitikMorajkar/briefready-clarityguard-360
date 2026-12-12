import {
  structuredExtractionResultSchema,
  type ExtractedItem,
  type ExtractionSources,
  type NonNullSourceType,
  type SourceReference,
  type StructuredExtractionResult,
} from '../../shared/extraction.ts';

export * from '../../shared/extraction.ts';

export type EvidenceVerificationErrorCode =
  | 'INVALID_SCHEMA'
  | 'MISSING_EXPLICIT_QUOTATION'
  | 'INCOMPLETE_SOURCE_PAIR'
  | 'ADDITIONAL_CONTEXT_UNAVAILABLE'
  | 'QUOTE_NOT_FOUND_IN_SOURCE'
  | 'QUOTE_IN_WRONG_SOURCE'
  | 'DUPLICATE_ITEM_ID';

export interface EvidenceVerificationError {
  code: EvidenceVerificationErrorCode;
  message: string;
  itemId?: string;
  sourceReferenceId?: string;
  field?: string;
}

export interface EvidenceVerificationSuccess {
  valid: true;
  result: StructuredExtractionResult;
  confirmedRequirements: ExtractedItem[];
  inferredSuggestions: ExtractedItem[];
  errors: [];
}

export interface EvidenceVerificationFailure {
  valid: false;
  result: null;
  confirmedRequirements: [];
  inferredSuggestions: [];
  errors: EvidenceVerificationError[];
}

export type EvidenceVerificationOutcome =
  | EvidenceVerificationSuccess
  | EvidenceVerificationFailure;

const REQUIREMENT_CATEGORIES = new Set<ExtractedItem['category']>([
  'functional_requirement',
  'non_functional_requirement',
  'deliverable',
  'constraint',
]);

/**
 * Inferred items must never be presented as confirmed requirements.
 * Only explicit items backed by a verified non-null quotation qualify.
 */
export function canPresentAsConfirmedRequirement(item: ExtractedItem): boolean {
  return (
    REQUIREMENT_CATEGORIES.has(item.category) &&
    item.epistemicStatus === 'explicit' &&
    typeof item.sourceQuote === 'string' &&
    item.sourceQuote.length > 0 &&
    item.sourceType !== null
  );
}

function checkExactQuoteInDeclaredSource(
  quote: string,
  declaredSourceType: NonNullSourceType,
  sources: ExtractionSources
): { ok: true } | { ok: false; code: EvidenceVerificationErrorCode; message: string } {
  if (quote.length === 0) {
    return {
      ok: false,
      code: 'MISSING_EXPLICIT_QUOTATION',
      message: 'Quotation must be a non-empty string.',
    };
  }

  const originalText = sources.originalRequest;
  const additionalText = sources.additionalContext ?? '';
  const hasAdditionalContext = typeof sources.additionalContext === 'string';

  if (declaredSourceType === 'original_request') {
    if (originalText.includes(quote)) {
      return { ok: true };
    }
    if (hasAdditionalContext && additionalText.includes(quote)) {
      return {
        ok: false,
        code: 'QUOTE_IN_WRONG_SOURCE',
        message:
          'Quotation declared as "original_request" was only found in "additional_context".',
      };
    }
    return {
      ok: false,
      code: 'QUOTE_NOT_FOUND_IN_SOURCE',
      message: 'Quotation is not an exact substring of originalRequest.',
    };
  }

  // declaredSourceType === 'additional_context'
  if (!hasAdditionalContext) {
    return {
      ok: false,
      code: 'ADDITIONAL_CONTEXT_UNAVAILABLE',
      message:
        'Quotation declared as "additional_context", but no additionalContext was provided.',
    };
  }

  if (additionalText.includes(quote)) {
    return { ok: true };
  }

  if (originalText.includes(quote)) {
    return {
      ok: false,
      code: 'QUOTE_IN_WRONG_SOURCE',
      message:
        'Quotation declared as "additional_context" was only found in "original_request".',
    };
  }

  return {
    ok: false,
    code: 'QUOTE_NOT_FOUND_IN_SOURCE',
    message: 'Quotation is not an exact substring of additionalContext.',
  };
}

function verifyExtractedItem(
  item: ExtractedItem,
  sources: ExtractionSources
): EvidenceVerificationError[] {
  const errors: EvidenceVerificationError[] = [];

  const hasQuote = item.sourceQuote !== null;
  const hasSourceType = item.sourceType !== null;

  // Missing information may have null sourceQuote and sourceType (when not explicit).
  if (item.epistemicStatus === 'explicit') {
    if (item.sourceQuote === null || item.sourceQuote === '' || item.sourceQuote.trim() === '') {
      errors.push({
        code: 'MISSING_EXPLICIT_QUOTATION',
        itemId: item.id,
        field: 'sourceQuote',
        message: `Explicit item "${item.id}" must include a non-empty supporting quotation.`,
      });
      return errors;
    }

    if (item.sourceType === null) {
      errors.push({
        code: 'INCOMPLETE_SOURCE_PAIR',
        itemId: item.id,
        field: 'sourceType',
        message: `Explicit item "${item.id}" must declare a valid sourceType.`,
      });
      return errors;
    }
  } else {
    // Inferred items (including missing_information) may omit both,
    // or provide both if pointing to triggering context. Never accept half-populated pairs.
    if (hasQuote !== hasSourceType) {
      errors.push({
        code: 'INCOMPLETE_SOURCE_PAIR',
        itemId: item.id,
        field: hasQuote ? 'sourceType' : 'sourceQuote',
        message: `Item "${item.id}" must provide both sourceQuote and sourceType, or set both to null.`,
      });
      return errors;
    }

    if (!hasQuote && !hasSourceType) {
      return errors;
    }
  }

  if (item.sourceQuote !== null && item.sourceType !== null) {
    const quoteCheck = checkExactQuoteInDeclaredSource(
      item.sourceQuote,
      item.sourceType,
      sources
    );

    if (!quoteCheck.ok) {
      errors.push({
        code: quoteCheck.code,
        itemId: item.id,
        field: 'sourceQuote',
        message: `Item "${item.id}": ${quoteCheck.message}`,
      });
    }
  }

  return errors;
}

function verifySourceReference(
  reference: SourceReference,
  sources: ExtractionSources
): EvidenceVerificationError[] {
  const quoteCheck = checkExactQuoteInDeclaredSource(
    reference.quote,
    reference.sourceType,
    sources
  );

  if (!quoteCheck.ok) {
    return [
      {
        code: quoteCheck.code,
        sourceReferenceId: reference.id,
        field: 'quote',
        message: `Source reference "${reference.id}": ${quoteCheck.message}`,
      },
    ];
  }

  return [];
}

/**
 * Validates raw extraction output against the Zod schema and deterministically verifies
 * all quotations against the unmodified originalRequest and additionalContext sources.
 * Never mutates or rewrites source text or invalid quotations.
 */
export function verifyExtractionEvidence(
  rawResult: unknown,
  sources: ExtractionSources
): EvidenceVerificationOutcome {
  const parsed = structuredExtractionResultSchema.safeParse(rawResult);

  if (!parsed.success) {
    return {
      valid: false,
      result: null,
      confirmedRequirements: [],
      inferredSuggestions: [],
      errors: parsed.error.issues.map((issue) => ({
        code: 'INVALID_SCHEMA',
        field: issue.path.join('.'),
        message: issue.message,
      })),
    };
  }

  const result = parsed.data;
  const errors: EvidenceVerificationError[] = [];
  const seenItemIds = new Set<string>();

  const allItems: ExtractedItem[] = [
    ...result.functionalRequirements,
    ...result.nonFunctionalRequirements,
    ...result.deliverables,
    ...result.constraints,
    ...result.ambiguousStatements,
    ...result.missingInformation,
  ];

  for (const item of allItems) {
    if (seenItemIds.has(item.id)) {
      errors.push({
        code: 'DUPLICATE_ITEM_ID',
        itemId: item.id,
        field: 'id',
        message: `Duplicate extracted item ID "${item.id}".`,
      });
    } else {
      seenItemIds.add(item.id);
    }

    errors.push(...verifyExtractedItem(item, sources));
  }

  for (const ref of result.sourceReferences) {
    errors.push(...verifySourceReference(ref, sources));
  }

  if (errors.length > 0) {
    return {
      valid: false,
      result: null,
      confirmedRequirements: [],
      inferredSuggestions: [],
      errors,
    };
  }

  const confirmedRequirements = allItems.filter(canPresentAsConfirmedRequirement);
  const inferredSuggestions = allItems.filter(
    (item) => item.epistemicStatus === 'inferred'
  );

  return {
    valid: true,
    result,
    confirmedRequirements,
    inferredSuggestions,
    errors: [],
  };
}
