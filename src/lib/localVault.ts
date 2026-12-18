import {
  REQUEST_STATUS,
  type ProjectRequest,
  type RequestStatus,
  type StructuredExtractionResult,
  projectRequestSchema,
} from '../types/request';
import type { SignOffRecord } from '../types/signOff';
import {
  createAndSaveRequest,
  loadStoredRequests,
  persistRequests,
  removeStoredRequest,
  saveExtractionToRequest,
  saveSignOffToRequest,
} from './storage';

const VAULT_STORAGE_KEY = 'briefready.vault.v1';

export type LocalVaultProject = {
  id: string;
  projectName: string;
  clientName: string;
  originalRequest: string;
  additionalContext: string;
  createdAt: string;
  updatedAt: string;
  status: string;
};

export type LocalVaultProjectListItem = {
  id: string;
  projectName: string;
  clientName: string;
  createdAt: string;
  updatedAt: string;
  status: string;
};

export type SaveProjectInput = {
  projectName: string;
  clientName: string;
  originalRequest: string;
  additionalContext: string;
  status: string;
  extraction: unknown | null;
  signOffRecord: unknown | null;
  approvedScenario: unknown | null;
};

export type RenameProjectInput = {
  projectName: string;
};

function mapToListItem(request: ProjectRequest): LocalVaultProjectListItem {
  return {
    id: request.id,
    projectName: request.projectName,
    clientName: request.clientName,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt ?? request.createdAt,
    status: request.status,
  };
}

export function loadLocalVaultProjects(): LocalVaultProjectListItem[] {
  const requests = loadStoredRequests();
  return requests.map(mapToListItem);
}

export function saveLocalVaultProject(
  input: SaveProjectInput
): { ok: true; project: LocalVaultProject } | { ok: false; error: string } {
  if (!input.projectName.trim()) {
    return { ok: false, error: 'Project name is required.' };
  }

  const existingRequests = loadStoredRequests();
  const created = createAndSaveRequest(
    {
      projectName: input.projectName.trim(),
      clientName: input.clientName.trim(),
      originalRequest: input.originalRequest,
      additionalContext: input.additionalContext,
    },
    existingRequests
  );

  // Save extraction if provided
  if (input.extraction) {
    saveExtractionToRequest(
      created.id,
      input.extraction as StructuredExtractionResult,
      loadStoredRequests()
    );
  }

  // Save sign-off record if provided
  if (input.signOffRecord) {
    saveSignOffToRequest(
      created.id,
      input.signOffRecord as SignOffRecord,
      loadStoredRequests()
    );
  }

  // Update status if provided and valid
  let resolvedStatus: RequestStatus = created.status;
  if (
    input.status &&
    (Object.values(REQUEST_STATUS) as string[]).includes(input.status)
  ) {
    resolvedStatus = input.status as RequestStatus;
    const requests = loadStoredRequests();
    const updated: ProjectRequest[] = requests.map((r) =>
      r.id === created.id ? { ...r, status: resolvedStatus } : r
    );
    persistRequests(updated);
  }

  return {
    ok: true,
    project: {
      id: created.id,
      projectName: created.projectName,
      clientName: created.clientName,
      originalRequest: created.originalRequest,
      additionalContext: created.additionalContext,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt ?? created.createdAt,
      status: resolvedStatus,
    },
  };
}

export function getLocalVaultProject(
  projectId: string
): { ok: true; project: ProjectRequest } | { ok: false; error: string } {
  const requests = loadStoredRequests();
  const project = requests.find((r) => r.id === projectId);
  if (!project) {
    return { ok: false, error: 'Project not found.' };
  }
  return { ok: true, project };
}

export function renameLocalVaultProject(
  projectId: string,
  input: RenameProjectInput
): { ok: true; project: LocalVaultProject } | { ok: false; error: string } {
  if (!input.projectName.trim()) {
    return { ok: false, error: 'Project name is required.' };
  }

  const requests = loadStoredRequests();
  const projectIndex = requests.findIndex((r) => r.id === projectId);
  if (projectIndex === -1) {
    return { ok: false, error: 'Project not found.' };
  }

  const updatedRequests = requests.map((r, idx) =>
    idx === projectIndex ? { ...r, projectName: input.projectName.trim() } : r
  );
  persistRequests(updatedRequests);

  const updated = updatedRequests[projectIndex];
  return {
    ok: true,
    project: {
      id: updated.id,
      projectName: updated.projectName,
      clientName: updated.clientName,
      originalRequest: updated.originalRequest,
      additionalContext: updated.additionalContext,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt ?? updated.createdAt,
      status: updated.status,
    },
  };
}

export function deleteLocalVaultProject(
  projectId: string
): { ok: true } | { ok: false; error: string } {
  const requests = loadStoredRequests();
  const exists = requests.some((r) => r.id === projectId);
  if (!exists) {
    return { ok: false, error: 'Project not found.' };
  }

  removeStoredRequest(projectId, requests);
  return { ok: true };
}

export function exportLocalVaultProject(
  projectId: string
): { ok: true; data: string } | { ok: false; error: string } {
  const result = getLocalVaultProject(projectId);
  if (!result.ok) {
    return result;
  }

  const exportData = {
    type: 'briefready-project',
    version: '1.0',
    exportedAt: new Date().toISOString(),
    project: result.project,
  };

  return { ok: true, data: JSON.stringify(exportData, null, 2) };
}

export function importLocalVaultProject(
  jsonData: string
): { ok: true; project: LocalVaultProject } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonData);
  } catch {
    return { ok: false, error: 'Invalid JSON format.' };
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    Array.isArray(parsed) ||
    (parsed as Record<string, unknown>).type !== 'briefready-project'
  ) {
    return { ok: false, error: 'Not a valid BriefReady project export.' };
  }

  const projectData = (parsed as Record<string, unknown>).project;
  if (!projectData || typeof projectData !== 'object') {
    return { ok: false, error: 'Missing project data in export.' };
  }

  const validated = projectRequestSchema.safeParse(projectData);
  if (!validated.success) {
    return {
      ok: false,
      error: `Invalid project data: ${validated.error.issues
        .map((i) => i.message)
        .join(', ')}`,
    };
  }

  const existingRequests = loadStoredRequests();
  const existingIds = new Set(existingRequests.map((item) => item.id));
  let newId = validated.data.id;
  while (existingIds.has(newId)) {
    const shortSegment = crypto.randomUUID?.().split('-')[0].toUpperCase() ?? Math.random().toString(36).substring(2, 8).toUpperCase();
    newId = `BR-${shortSegment}`;
  }

  const importedRequest: ProjectRequest = {
    ...validated.data,
    id: newId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const nextRequests = [importedRequest, ...existingRequests];
  persistRequests(nextRequests);

  return {
    ok: true,
    project: {
      id: importedRequest.id,
      projectName: importedRequest.projectName,
      clientName: importedRequest.clientName,
      originalRequest: importedRequest.originalRequest,
      additionalContext: importedRequest.additionalContext,
      createdAt: importedRequest.createdAt,
      updatedAt: importedRequest.updatedAt ?? importedRequest.createdAt,
      status: importedRequest.status,
    },
  };
}
