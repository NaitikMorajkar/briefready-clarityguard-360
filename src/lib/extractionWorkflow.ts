import type { ExtractRequestFailure, ExtractRequestOutcome } from '../api/extraction';
import { saveExtractionToRequest } from './storage';
import {
  REQUEST_STATUS,
  type ExtractedItem,
  type ProjectRequest,
  type StructuredExtractionResult,
} from '../types/request';

export interface ExtractionSuccessNotice {
  requestId: string;
  projectName: string;
  extractedAt: string;
}

export interface ExtractionSummaryCounts {
  confirmedCount: number;
  inferredCount: number;
  ambiguousAndMissingCount: number;
  sourceReferenceCount: number;
  totalItems: number;
}

export interface ExtractionRunnerState {
  requests: ProjectRequest[];
  selectedAnalysisRequestId: string | null;
  extractingIds: string[];
  extractionErrors: Record<string, ExtractRequestFailure>;
  lastSuccessNotice: ExtractionSuccessNotice | null;
}

/**
 * Mirrors the backend epistemic gate: an item is confirmed client evidence
 * only if its epistemicStatus is 'explicit' and it carries a non-empty quote and sourceType.
 */
export function isConfirmedEvidenceItem(item: ExtractedItem): boolean {
  return (
    item.epistemicStatus === 'explicit' &&
    item.sourceQuote !== null &&
    item.sourceQuote.trim().length > 0 &&
    item.sourceType !== null
  );
}

export function getAllExtractedItems(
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

export function computeExtractionSummary(
  extraction: StructuredExtractionResult
): ExtractionSummaryCounts {
  const allItems = getAllExtractedItems(extraction);
  const confirmedCount = allItems.filter(isConfirmedEvidenceItem).length;
  const inferredCount = allItems.filter(
    (item) => item.epistemicStatus === 'inferred'
  ).length;

  return {
    confirmedCount,
    inferredCount,
    ambiguousAndMissingCount:
      extraction.ambiguousStatements.length + extraction.missingInformation.length,
    sourceReferenceCount: extraction.sourceReferences.length,
    totalItems: allItems.length,
  };
}

export function resolveActiveWorkspaceRequest(
  requests: ProjectRequest[],
  selectedRequestId: string | null
): ProjectRequest | null {
  if (requests.length === 0) {
    return null;
  }

  if (selectedRequestId) {
    const matched = requests.find((req) => req.id === selectedRequestId);
    if (matched) {
      return matched;
    }
  }

  return requests.find((req) => Boolean(req.extraction)) ?? requests[0];
}

export async function runExtractionTransition(options: {
  request: ProjectRequest;
  inFlightIds: Set<string>;
  executeExtract: (request: ProjectRequest) => Promise<ExtractRequestOutcome>;
  getRequests: () => ProjectRequest[];
  setRequests: (updater: (prev: ProjectRequest[]) => ProjectRequest[]) => void;
  setExtractingIds: (updater: (prev: string[]) => string[]) => void;
  setExtractionErrors: (
    updater: (
      prev: Record<string, ExtractRequestFailure>
    ) => Record<string, ExtractRequestFailure>
  ) => void;
  onSuccess?: (updatedRequest: ProjectRequest) => void;
  storage?: Pick<Storage, 'setItem'>;
}): Promise<ExtractRequestOutcome | null> {
  const {
    request,
    inFlightIds,
    executeExtract,
    setRequests,
    setExtractingIds,
    setExtractionErrors,
    onSuccess,
    storage,
  } = options;

  // Guard against duplicate concurrent extraction submissions for the same request
  if (inFlightIds.has(request.id)) {
    return null;
  }

  inFlightIds.add(request.id);
  setExtractingIds((prev) =>
    prev.includes(request.id) ? prev : [...prev, request.id]
  );
  setExtractionErrors((prev) => {
    if (!(request.id in prev)) {
      return prev;
    }
    const next = { ...prev };
    delete next[request.id];
    return next;
  });

  try {
    const outcome = await executeExtract(request);

    if (outcome.ok) {
      setRequests((prev) =>
        saveExtractionToRequest(
          request.id,
          outcome.extraction,
          prev,
          storage
        )
      );

      if (onSuccess) {
        const updatedRecord: ProjectRequest = {
          ...request,
          status: REQUEST_STATUS.EXTRACTED,
          extraction: outcome.extraction,
        };
        onSuccess(updatedRecord);
      }
    } else if (outcome.code !== 'ABORTED') {
      setExtractionErrors((prev) => ({
        ...prev,
        [request.id]: outcome,
      }));
    }

    return outcome;
  } finally {
    inFlightIds.delete(request.id);
    setExtractingIds((prev) => prev.filter((id) => id !== request.id));
  }
}
