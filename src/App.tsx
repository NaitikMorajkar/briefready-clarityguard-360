import { useCallback, useEffect, useRef, useState } from 'react';
import {
  extractRequest,
  type ExtractRequestFailure,
} from './api/extraction';
import { fetchBackendHealth, type HealthCheckOutcome } from './api/health';
import { AnalysisResults } from './components/AnalysisResults';
import { Dashboard } from './components/Dashboard';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { IntroHero3D } from './components/IntroHero3D';
import { Layout } from './components/Layout';
import { NewRequestWorkspace } from './components/NewRequestWorkspace';
import { RequirementImpactSimulator } from './components/RequirementImpactSimulator';
import { RequestDetailModal } from './components/RequestDetailModal';
import { RequestHistory } from './components/RequestHistory';
import { ScopeDriftDetector } from './components/scopeDrift/ScopeDriftDetector';
import { MyProjects } from './components/vault/MyProjects';
import { SaveProjectDialog } from './components/vault/ProjectDialogs';
import {
  runExtractionTransition,
  type ExtractionSuccessNotice,
} from './lib/extractionWorkflow';
import {
  saveLocalVaultProject,
} from './lib/localVault';
import {
  createAndSaveRequest,
  loadStoredRequests,
  removeStoredRequest,
  saveSignOffToRequest,
} from './lib/storage';
import type {
  CreateProjectRequestInput,
  ProjectRequest,
  RequestStatus,
  StructuredExtractionResult,
  WorkspaceView,
} from './types/request';
import type { SignOffRecord } from './types/signOff';

const VIEW_METADATA: Record<
  WorkspaceView,
  { title: string; description: string }
> = {
  dashboard: {
    title: 'Dashboard',
    description: 'Overview of captured client requests and workspace readiness.',
  },
  'new-request': {
    title: 'New Request',
    description: 'Capture verbatim client input before requirements analysis.',
  },
  history: {
    title: 'Request History',
    description: 'Inspect, search, extract, or manage saved project intake records.',
  },
  clarityguard: {
    title: 'ClarityGuard Workspace',
    description:
      'Structured extraction and evidence tracing grounded strictly in the client brief.',
  },
  'impact-simulator': {
    title: 'Requirement Impact Simulator',
    description:
      'Simulate the impact of proposed requirement changes on verified project evidence.',
  },
  vault: {
    title: 'Project Vault',
    description: 'Your saved project briefs, stored locally in this browser.',
  },
  'scope-drift': {
    title: 'Scope Drift Detector',
    description: 'Compare new client requests against the approved baseline.',
  },
};

function AppWithAuth() {
  const [activeView, setActiveView] = useState<WorkspaceView>('dashboard');
  const [requests, setRequests] = useState<ProjectRequest[]>(() =>
    loadStoredRequests()
  );
  const [selectedRequest, setSelectedRequest] = useState<ProjectRequest | null>(
    null
  );
  const [pendingDeleteRequest, setPendingDeleteRequest] =
    useState<ProjectRequest | null>(null);

  const [selectedAnalysisRequestId, setSelectedAnalysisRequestId] = useState<
    string | null
  >(null);
  const [extractingIds, setExtractingIds] = useState<string[]>([]);
  const [extractionErrors, setExtractionErrors] = useState<
    Record<string, ExtractRequestFailure>
  >({});
  const [lastSuccessNotice, setLastSuccessNotice] =
    useState<ExtractionSuccessNotice | null>(null);

  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [saveDialogRequest, setSaveDialogRequest] = useState<ProjectRequest | null>(null);
  const [saveDialogExtraction, setSaveDialogExtraction] = useState<StructuredExtractionResult | null>(null);
  const [saveDialogSignOff, setSaveDialogSignOff] = useState<SignOffRecord | null>(null);
  const [saveDialogScenario, setSaveDialogScenario] = useState<unknown | null>(null);

  const inFlightExtractionIdsRef = useRef<Set<string>>(new Set());
  const requestsRef = useRef<ProjectRequest[]>(requests);
  requestsRef.current = requests;

  const [healthOutcome, setHealthOutcome] = useState<HealthCheckOutcome | null>(
    null
  );
  const [isCheckingHealth, setIsCheckingHealth] = useState<boolean>(true);

  const runHealthCheck = useCallback(async (signal?: AbortSignal) => {
    setIsCheckingHealth(true);
    const result = await fetchBackendHealth(signal);
    if (!signal?.aborted) {
      setHealthOutcome(result);
      setIsCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void runHealthCheck(controller.signal);
    return () => controller.abort();
  }, [runHealthCheck]);

  const handleSaveRequest = useCallback(
    (input: CreateProjectRequestInput): ProjectRequest => {
      const created = createAndSaveRequest(input, requestsRef.current);
      setRequests((prev) => [created, ...prev]);
      return created;
    },
    []
  );

  const handleConfirmDelete = useCallback((requestId: string) => {
    setRequests((prev) => removeStoredRequest(requestId, prev));
    setPendingDeleteRequest(null);
    setSelectedRequest((current) =>
      current?.id === requestId ? null : current
    );
    setSelectedAnalysisRequestId((current) =>
      current === requestId ? null : current
    );
    setExtractionErrors((prev) => {
      if (!(requestId in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[requestId];
      return next;
    });
    setLastSuccessNotice((current) =>
      current?.requestId === requestId ? null : current
    );
  }, []);

  const handleDismissError = useCallback((requestId: string) => {
    setExtractionErrors((prev) => {
      if (!(requestId in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[requestId];
      return next;
    });
  }, []);

  const handleOpenExtraction = useCallback((request: ProjectRequest) => {
    setSelectedAnalysisRequestId(request.id);
    setActiveView('clarityguard');
  }, []);

  const handleExtractRequest = useCallback(async (request: ProjectRequest) => {
    setLastSuccessNotice((current) =>
      current?.requestId === request.id ? null : current
    );

    await runExtractionTransition({
      request,
      inFlightIds: inFlightExtractionIdsRef.current,
      executeExtract: (target) => extractRequest(target),
      getRequests: () => requestsRef.current,
      setRequests,
      setExtractingIds,
      setExtractionErrors,
      onSuccess: (updatedRecord) => {
        setSelectedRequest((current) =>
          current?.id === updatedRecord.id ? updatedRecord : current
        );
        setSelectedAnalysisRequestId(updatedRecord.id);
        if (updatedRecord.extraction) {
          setLastSuccessNotice({
            requestId: updatedRecord.id,
            projectName: updatedRecord.projectName,
            extractedAt: updatedRecord.extraction.extractedAt,
          });
        }
        setActiveView('clarityguard');
      },
    });
  }, []);

  const handleUpdateSignOff = useCallback(
    (requestId: string, signOff: SignOffRecord) => {
      const nextRequests = saveSignOffToRequest(
        requestId,
        signOff,
        requestsRef.current
      );
      setRequests(nextRequests);
    },
    []
  );

  const handleOpenSaveDialog = useCallback(
    (request: ProjectRequest, extraction: any, signOffRecord: any, approvedScenario: any) => {
      setSaveDialogRequest(request);
      setSaveDialogExtraction(extraction);
      setSaveDialogSignOff(signOffRecord);
      setSaveDialogScenario(approvedScenario);
      setShowSaveDialog(true);
    },
    []
  );

  const handleSaveToVault = useCallback(() => {
    if (!saveDialogRequest) return;

    const input = {
      projectName: saveDialogRequest.projectName,
      clientName: saveDialogRequest.clientName,
      originalRequest: saveDialogRequest.originalRequest,
      additionalContext: saveDialogRequest.additionalContext,
      status: saveDialogRequest.status,
      extraction: saveDialogExtraction,
      signOffRecord: saveDialogSignOff,
      approvedScenario: saveDialogScenario,
    };

    const result = saveLocalVaultProject(input);
    if (result.ok) {
      setShowSaveDialog(false);
      setSaveDialogRequest(null);
      setSaveDialogExtraction(null);
      setSaveDialogSignOff(null);
      setSaveDialogScenario(null);
    }
  }, [saveDialogRequest, saveDialogExtraction, saveDialogSignOff, saveDialogScenario]);

  const handleCloseSaveDialog = useCallback(() => {
    setShowSaveDialog(false);
    setSaveDialogRequest(null);
    setSaveDialogExtraction(null);
    setSaveDialogSignOff(null);
    setSaveDialogScenario(null);
  }, []);

  const currentMeta = VIEW_METADATA[activeView];

  return (
    <>
      <IntroHero3D />
        <Layout
          activeView={activeView}
          onSelectView={setActiveView}
          pageTitle={currentMeta.title}
          pageDescription={currentMeta.description}
          requestCount={requests.length}
          healthOutcome={healthOutcome}
          isCheckingHealth={isCheckingHealth}
          onRefreshHealth={() => {
            void runHealthCheck();
          }}
        >
          {activeView === 'dashboard' && (
            <Dashboard
              requests={requests}
              onNavigate={setActiveView}
              onOpenRequest={setSelectedRequest}
            />
          )}

          {activeView === 'new-request' && (
            <NewRequestWorkspace
              onSaveRequest={handleSaveRequest}
              onOpenRequest={setSelectedRequest}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'history' && (
            <RequestHistory
              requests={requests}
              extractingIds={extractingIds}
              extractionErrors={extractionErrors}
              onExtractRequest={(request) => {
                void handleExtractRequest(request);
              }}
              onOpenExtraction={handleOpenExtraction}
              onDismissExtractionError={handleDismissError}
              onOpenRequest={setSelectedRequest}
              onRequestDelete={setPendingDeleteRequest}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'clarityguard' && (
            <AnalysisResults
              requests={requests}
              selectedRequestId={selectedAnalysisRequestId}
              onSelectRequestId={setSelectedAnalysisRequestId}
              extractingIds={extractingIds}
              extractionErrors={extractionErrors}
              successNotice={lastSuccessNotice}
              onDismissSuccessNotice={() => setLastSuccessNotice(null)}
              onDismissExtractionError={handleDismissError}
              onExtractRequest={(request) => {
                void handleExtractRequest(request);
              }}
              onOpenRequestDetail={setSelectedRequest}
              onNavigate={setActiveView}
              onUpdateSignOff={handleUpdateSignOff}
              onSaveToVault={handleOpenSaveDialog}
            />
          )}

          {activeView === 'impact-simulator' && (
            <RequirementImpactSimulator
              requests={requests}
              selectedRequestId={selectedAnalysisRequestId}
              onSelectRequestId={setSelectedAnalysisRequestId}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'vault' && (
            <MyProjects
              onOpenProject={(project) => {
                setSelectedAnalysisRequestId(project.id);
                setActiveView('clarityguard');
                setRequests((prev) => {
                  const existing = prev.find((r) => r.id === project.id);
                  if (existing) {
                    return prev;
                  }
                  return [
                    {
                      ...project,
                      extraction: undefined,
                      signOffRecord: undefined,
                      approvedScenario: undefined,
                    } as ProjectRequest,
                    ...prev,
                  ];
                });
              }}
              onSaveNewProject={() => {
                setActiveView('new-request');
              }}
            />
          )}

          {activeView === 'scope-drift' && (
            <ScopeDriftDetector
              requests={requests}
              selectedRequestId={selectedAnalysisRequestId}
              onSelectRequestId={setSelectedAnalysisRequestId}
              onSendToImpactSimulator={(changeId, change) => {
                setActiveView('impact-simulator');
                setSelectedAnalysisRequestId(changeId);
              }}
              onRequestClarification={(changeId, change, question) => {
                setActiveView('clarityguard');
                setSelectedAnalysisRequestId(changeId);
              }}
              onNavigate={setActiveView}
            />
          )}

          {/* Save to vault dialog */}
          {showSaveDialog && saveDialogRequest && (
            <SaveProjectDialog
              open={showSaveDialog}
              onClose={handleCloseSaveDialog}
              onSaved={handleSaveToVault}
              currentRequest={saveDialogRequest}
              extraction={saveDialogExtraction}
              signOffRecord={saveDialogSignOff}
              approvedScenario={saveDialogScenario}
            />
          )}
        </Layout>
        <RequestDetailModal
          request={selectedRequest}
          onClose={() => setSelectedRequest(null)}
          onRequestDelete={(request) => setPendingDeleteRequest(request)}
        />
        <DeleteConfirmModal
          request={pendingDeleteRequest}
          onCancel={() => setPendingDeleteRequest(null)}
          onConfirm={handleConfirmDelete}
        />
      </>
    );
}

export default function App() {
  return <AppWithAuth />;
}
