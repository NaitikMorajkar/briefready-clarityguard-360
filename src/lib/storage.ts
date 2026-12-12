import {
  REQUEST_STATUS,
  createProjectRequestSchema,
  projectRequestSchema,
  type CreateProjectRequestInput,
  type ProjectRequest,
  type StructuredExtractionResult,
} from '../types/request';
import type { SignOffRecord } from '../types/signOff';

const STORAGE_KEY = 'briefready.requests.v1';

export function generateRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    const shortSegment = crypto.randomUUID().split('-')[0].toUpperCase();
    return `BR-${shortSegment}`;
  }
  const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase();
  const timePart = Date.now().toString(36).slice(-4).toUpperCase();
  return `BR-${timePart}${randomPart}`;
}

export function loadStoredRequests(
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined
): ProjectRequest[] {
  if (!storage) {
    return [];
  }

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsedJson: unknown = JSON.parse(raw);
    if (!Array.isArray(parsedJson)) {
      return [];
    }

    const validRequests: ProjectRequest[] = [];
    for (const item of parsedJson) {
      const parsedItem = projectRequestSchema.safeParse(item);
      if (parsedItem.success) {
        validRequests.push(parsedItem.data);
      }
    }

    return validRequests.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } catch {
    return [];
  }
}

export function persistRequests(
  requests: ProjectRequest[],
  storage: Pick<Storage, 'setItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined
): void {
  if (!storage) {
    return;
  }

  storage.setItem(STORAGE_KEY, JSON.stringify(requests));
}

export function createAndSaveRequest(
  input: CreateProjectRequestInput,
  existingRequests: ProjectRequest[],
  storage?: Pick<Storage, 'setItem'>
): ProjectRequest {
  const validated = createProjectRequestSchema.parse(input);

  const existingIds = new Set(existingRequests.map((item) => item.id));
  let id = generateRequestId();
  while (existingIds.has(id)) {
    id = generateRequestId();
  }

  const newRequest: ProjectRequest = {
    id,
    projectName: validated.projectName,
    clientName: validated.clientName,
    originalRequest: validated.originalRequest,
    additionalContext: validated.additionalContext,
    createdAt: new Date().toISOString(),
    status: REQUEST_STATUS.SAVED_AWAITING_ANALYSIS,
  };

  const nextRequests = [newRequest, ...existingRequests];
  persistRequests(nextRequests, storage);

  return newRequest;
}

export function saveExtractionToRequest(
  requestId: string,
  extraction: StructuredExtractionResult,
  existingRequests: ProjectRequest[],
  storage?: Pick<Storage, 'setItem'>
): ProjectRequest[] {
  const nextRequests = existingRequests.map((item) => {
    if (item.id !== requestId) {
      return item;
    }

    // Preserve ID, timestamps, projectName, clientName, originalRequest, and additionalContext unchanged
    return {
      ...item,
      status: REQUEST_STATUS.EXTRACTED,
      extraction,
    };
  });

  persistRequests(nextRequests, storage);
  return nextRequests;
}

export function removeStoredRequest(
  requestId: string,
  existingRequests: ProjectRequest[],
  storage?: Pick<Storage, 'setItem'>
): ProjectRequest[] {
  const nextRequests = existingRequests.filter((item) => item.id !== requestId);
  persistRequests(nextRequests, storage);
  return nextRequests;
}

export function saveSignOffToRequest(
  requestId: string,
  signOffRecord: SignOffRecord,
  existingRequests: ProjectRequest[],
  storage?: Pick<Storage, 'setItem'>
): ProjectRequest[] {
  const nextRequests = existingRequests.map((item) => {
    if (item.id !== requestId) {
      return item;
    }

    return {
      ...item,
      signOffRecord,
    };
  });

  persistRequests(nextRequests, storage);
  return nextRequests;
}


