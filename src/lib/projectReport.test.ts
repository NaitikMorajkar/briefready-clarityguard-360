import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  compileComprehensiveProjectReport,
  computeProjectReadiness,
  extractUnifiedClarificationQuestions,
  REPORT_DISCLAIMER,
  REPORT_VERSION,
} from './projectReport';
import {
  buildProjectReportPdf,
  buildSignOffPdf,
  generateReportJson,
  generateRequirementsCsv,
  validateReportForExport,
} from './exportEngine';
import { saveSignOffToRequest } from './storage';
import type {
  ProjectRequest,
  StructuredExtractionResult,
} from '../types/request';
import type { GapRadarSummary } from '../types/gapRadar';
import type { ConflictDetectorSummary } from '../types/conflictDetector';
import type { ScopeGuardSummary } from '../types/scopeGuard';
import type { SignOffRecord } from '../types/signOff';

function createDummyRequest(): ProjectRequest {
  return {
    id: 'BR-TEST-01',
    projectName: 'Fleet Dispatch Portal',
    clientName: 'Logistics Co',
    originalRequest: 'Must build web dashboard for dispatchers with CSV export. Budget is $40,000.',
    additionalContext: 'Launch target is Q3 2026.',
    createdAt: '2026-12-11T12:00:00.000Z',
    status: 'Requirements extracted',
  };
}

function createDummyExtraction(): StructuredExtractionResult {
  return {
    requestId: 'BR-TEST-01',
    extractedAt: '2026-12-11T12:05:00.000Z',
    provider: 'gemini',
    model: 'gemini-4-hydrogen',
    functionalRequirements: [
      {
        id: 'FR-01',
        category: 'functional_requirement',
        description: 'Web dashboard for dispatchers.',
        sourceQuote: 'web dashboard for dispatchers',
        sourceType: 'original_request',
        epistemicStatus: 'explicit',
        confidence: 'high',
      },
      {
        id: 'FR-02',
        category: 'functional_requirement',
        description: 'AI route optimization (suggested).',
        sourceQuote: null,
        sourceType: null,
        epistemicStatus: 'inferred',
        confidence: null,
      },
    ],
    nonFunctionalRequirements: [],
    deliverables: [
      {
        id: 'DEL-01',
        category: 'deliverable',
        description: 'CSV export functionality.',
        sourceQuote: 'CSV export',
        sourceType: 'original_request',
        epistemicStatus: 'explicit',
        confidence: 'high',
      },
    ],
    constraints: [],
    ambiguousStatements: [],
    missingInformation: [],
    sourceReferences: [],
  };
}

function createDummyGapSummary(): GapRadarSummary {
  return {
    totalGaps: 1,
    criticalCount: 0,
    highCount: 1,
    mediumCount: 0,
    lowCount: 0,
    gaps: [
      {
        id: 'GAP-01',
        category: 'technical',
        severity: 'high',
        title: 'Unspecified Backend Database',
        description: 'No database technology named in brief.',
        impactRationale: 'Architecture decisions cannot proceed without storage spec.',
        clarificationQuestions: ['Which database engine does the client standard require?'],
      },
    ],
  };
}

function createDummyConflictSummary(): ConflictDetectorSummary {
  return {
    totalConflicts: 0,
    criticalCount: 0,
    highCount: 0,
    mediumCount: 0,
    lowCount: 0,
    conflicts: [],
  };
}

function createDummyScopeSummary(): ScopeGuardSummary {
  return {
    totalItems: 3,
    inScopeCount: 2,
    outOfScopeCount: 1,
    needsClarificationCount: 0,
    scopeCreepRiskCount: 0,
    items: [
      {
        id: 'SCOPE-IN-01',
        title: 'Confirmed Scope: DEL-01',
        description: 'CSV export tool',
        classification: 'in_scope',
        severity: 'low',
        sourceQuote: 'CSV export',
        sourceType: 'original_request',
        explanation: 'Confirmed deliverable.',
        potentialImpact: 'Core feature.',
        recommendedAction: 'Build in sprint 1.',
      },
      {
        id: 'SCOPE-OUT-01',
        title: 'Excluded Mobile App',
        description: 'Mobile app support is excluded from v1.',
        classification: 'out_of_scope',
        severity: 'high',
        sourceQuote: 'Mobile app support is excluded',
        sourceType: 'original_request',
        explanation: 'Explicitly excluded.',
        potentialImpact: 'Must not build without change order.',
        recommendedAction: 'Enforce boundary.',
      },
    ],
  };
}

describe('Phase 5 — Report Generation, Export Center & Client Sign-Off', () => {
  it('1. compiles comprehensive project report with all sections and metadata', () => {
    const request = createDummyRequest();
    const extraction = createDummyExtraction();
    const gapSummary = createDummyGapSummary();
    const conflictSummary = createDummyConflictSummary();
    const scopeSummary = createDummyScopeSummary();

    const report = compileComprehensiveProjectReport(
      request,
      extraction,
      gapSummary,
      conflictSummary,
      scopeSummary,
      null
    );

    assert.ok(report.reportMetadata.reportId.startsWith('REPORT-BR-TEST-01'));
    assert.equal(report.reportMetadata.reportVersion, REPORT_VERSION);
    assert.equal(report.reportMetadata.disclaimer, REPORT_DISCLAIMER);
    assert.equal(report.projectInfo.projectName, 'Fleet Dispatch Portal');
    assert.equal(report.projectInfo.clientName, 'Logistics Co');
    assert.equal(report.extractionSummary.confirmedCount, 2);
    assert.equal(report.extractionSummary.inferredCount, 1);
    assert.equal(report.gapAnalysis.totalGaps, 1);
    assert.equal(report.conflictAnalysis.totalConflicts, 0);
    assert.equal(report.scopeAnalysis.totalItems, 3);
  });

  it('2. strictly separates explicit confirmed evidence from inferred suggestions in report', () => {
    const request = createDummyRequest();
    const extraction = createDummyExtraction();
    const gapSummary = createDummyGapSummary();
    const conflictSummary = createDummyConflictSummary();
    const scopeSummary = createDummyScopeSummary();

    const report = compileComprehensiveProjectReport(
      request,
      extraction,
      gapSummary,
      conflictSummary,
      scopeSummary,
      null
    );

    // Explicit confirmed items have quotes and explicit epistemic status
    for (const item of report.extractionSummary.confirmedRequirements) {
      assert.equal(item.epistemicStatus, 'explicit');
      assert.ok(item.sourceQuote);
      assert.ok(item.sourceType);
    }

    // Inferred items must never be marked confirmed
    for (const item of report.extractionSummary.inferredSuggestions) {
      assert.equal(item.epistemicStatus, 'inferred');
    }
    assert.ok(report.extractionSummary.inferredSuggestions.some((i) => i.id === 'FR-02'));
  });

  it('3. generates valid formatted JSON data package', () => {
    const report = compileComprehensiveProjectReport(
      createDummyRequest(),
      createDummyExtraction(),
      createDummyGapSummary(),
      createDummyConflictSummary(),
      createDummyScopeSummary(),
      null
    );

    const json = generateReportJson(report);
    assert.ok(typeof json === 'string');
    const parsed = JSON.parse(json);
    assert.equal(parsed.projectInfo.projectName, 'Fleet Dispatch Portal');
    assert.equal(parsed.extractionSummary.confirmedCount, 2);
    assert.equal(parsed.reportMetadata.reportVersion, 'v1.0.0');
  });

  it('4. generates valid CSV requirements matrix with escaped cells', () => {
    const extraction = createDummyExtraction();
    // Add an item containing commas and quotes to test CSV escaping
    extraction.functionalRequirements.push({
      id: 'FR-ESCAPED',
      category: 'functional_requirement',
      description: 'Allows filtering by "urgent, high-priority", and standard tags.',
      sourceQuote: 'urgent, high-priority',
      sourceType: 'original_request',
      epistemicStatus: 'explicit',
      confidence: 'medium',
    });

    const report = compileComprehensiveProjectReport(
      createDummyRequest(),
      extraction,
      createDummyGapSummary(),
      createDummyConflictSummary(),
      createDummyScopeSummary(),
      null
    );

    const csv = generateRequirementsCsv(report);
    assert.ok(csv.includes('Requirement ID,Category,Epistemic Status,Description'));
    assert.ok(csv.includes('FR-01'));
    assert.ok(csv.includes('DEL-01'));
    // Verify escaped double quotes in CSV
    assert.ok(csv.includes('""urgent, high-priority""'));
  });

  it('5. builds a multi-page jsPDF document instance successfully', () => {
    const report = compileComprehensiveProjectReport(
      createDummyRequest(),
      createDummyExtraction(),
      createDummyGapSummary(),
      createDummyConflictSummary(),
      createDummyScopeSummary(),
      null
    );

    const doc = buildProjectReportPdf(report);
    assert.ok(doc);
    assert.ok(doc.getNumberOfPages() >= 1);
  });

  it('6. evaluates readiness level as blocked when critical gaps or conflicts are present', () => {
    const extraction = createDummyExtraction();
    const gapSummary = createDummyGapSummary();
    gapSummary.criticalCount = 1; // Critical missing budget or deadline
    const conflictSummary = createDummyConflictSummary();
    const scopeSummary = createDummyScopeSummary();

    const readiness = computeProjectReadiness(
      extraction,
      gapSummary,
      conflictSummary,
      scopeSummary,
      null
    );

    assert.equal(readiness.readinessLevel, 'blocked');
    assert.ok(readiness.readinessScore <= 75);
    assert.ok(readiness.readinessReasons.some((r) => r.includes('critical gap')));
  });

  it('7. never auto-generates client approvals and respects explicit approval transitions', () => {
    const request = createDummyRequest();
    const extraction = createDummyExtraction();
    const gapSummary = createDummyGapSummary();
    gapSummary.criticalCount = 0;
    gapSummary.highCount = 0;
    const conflictSummary = createDummyConflictSummary();
    const scopeSummary = createDummyScopeSummary();

    // Without signOffRecord, default status must be pending_review
    const defaultReadiness = computeProjectReadiness(
      extraction,
      gapSummary,
      conflictSummary,
      scopeSummary,
      null
    );
    assert.equal(defaultReadiness.approvalStatus, 'pending_review');
    assert.notEqual(defaultReadiness.readinessLevel, 'ready');

    // With explicit Approved sign-off record
    const approvedSignOff: SignOffRecord = {
      id: 'SIGNOFF-01',
      requestId: request.id,
      projectName: request.projectName,
      clientName: request.clientName,
      status: 'approved',
      reviewerName: 'Jane Doe',
      reviewerRole: 'VP Product',
      approvalDate: new Date().toISOString(),
      comments: 'All requirements verified and approved.',
      reportVersion: 'v1.0.0',
      resolvedClarificationIds: ['GAP-01'],
      disclaimer: REPORT_DISCLAIMER,
    };

    const approvedReadiness = computeProjectReadiness(
      extraction,
      gapSummary,
      conflictSummary,
      scopeSummary,
      approvedSignOff
    );
    assert.equal(approvedReadiness.approvalStatus, 'approved');
    assert.equal(approvedReadiness.readinessLevel, 'ready');
    assert.equal(approvedReadiness.resolvedClarificationQuestions, 1);
  });

  it('8. marks readiness as blocked when changes are requested by client', () => {
    const extraction = createDummyExtraction();
    const gapSummary = createDummyGapSummary();
    gapSummary.criticalCount = 0;
    const conflictSummary = createDummyConflictSummary();
    const scopeSummary = createDummyScopeSummary();

    const changesRequestedSignOff: SignOffRecord = {
      id: 'SIGNOFF-02',
      requestId: 'BR-TEST-01',
      projectName: 'Test',
      clientName: 'Client',
      status: 'changes_requested',
      reviewerName: 'John Stakeholder',
      reviewerRole: 'Lead',
      approvalDate: new Date().toISOString(),
      comments: 'Need to add multi-tenancy before we can approve.',
      reportVersion: 'v1.0.0',
      resolvedClarificationIds: [],
      disclaimer: REPORT_DISCLAIMER,
    };

    const readiness = computeProjectReadiness(
      extraction,
      gapSummary,
      conflictSummary,
      scopeSummary,
      changesRequestedSignOff
    );

    assert.equal(readiness.approvalStatus, 'changes_requested');
    assert.equal(readiness.readinessLevel, 'blocked');
    assert.ok(readiness.readinessReasons.some((r) => r.includes('changes requested')));
  });

  it('9. persists sign-off record cleanly using saveSignOffToRequest', () => {
    const requests = [createDummyRequest()];
    const signOff: SignOffRecord = {
      id: 'SIGNOFF-PERSIST',
      requestId: 'BR-TEST-01',
      projectName: 'Fleet Dispatch Portal',
      clientName: 'Logistics Co',
      status: 'approved',
      reviewerName: 'Audit Officer',
      reviewerRole: 'Compliance Lead',
      approvalDate: '2026-12-11T12:30:00.000Z',
      comments: 'Sign-off validated.',
      reportVersion: 'v1.0.0',
      resolvedClarificationIds: [],
      disclaimer: REPORT_DISCLAIMER,
    };

    const updated = saveSignOffToRequest('BR-TEST-01', signOff, requests);
    assert.equal(updated.length, 1);
    assert.ok(updated[0].signOffRecord);
    assert.equal(updated[0].signOffRecord?.status, 'approved');
    assert.equal(updated[0].signOffRecord?.reviewerName, 'Audit Officer');
    // Ensure originalRequest and timestamps were not mutated
    assert.equal(updated[0].originalRequest, requests[0].originalRequest);
    assert.equal(updated[0].createdAt, requests[0].createdAt);
  });

  it('10. handles empty projects and missing optional fields without throwing', () => {
    const emptyRequest: ProjectRequest = {
      id: 'BR-EMPTY-01',
      projectName: 'Empty Project',
      clientName: '',
      originalRequest: 'Short brief.',
      additionalContext: '',
      createdAt: '2026-12-11T00:00:00.000Z',
      status: 'Saved — awaiting analysis',
    };

    const emptyExtraction: StructuredExtractionResult = {
      requestId: 'BR-EMPTY-01',
      extractedAt: '2026-12-11T00:01:00.000Z',
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      functionalRequirements: [],
      nonFunctionalRequirements: [],
      deliverables: [],
      constraints: [],
      ambiguousStatements: [],
      missingInformation: [],
      sourceReferences: [],
    };

    const emptyGaps: GapRadarSummary = {
      totalGaps: 0,
      criticalCount: 0,
      highCount: 0,
      mediumCount: 0,
      lowCount: 0,
      gaps: [],
    };

    const emptyConflicts: ConflictDetectorSummary = {
      totalConflicts: 0,
      criticalCount: 0,
      highCount: 0,
      mediumCount: 0,
      lowCount: 0,
      conflicts: [],
    };

    const emptyScope: ScopeGuardSummary = {
      totalItems: 0,
      inScopeCount: 0,
      outOfScopeCount: 0,
      needsClarificationCount: 0,
      scopeCreepRiskCount: 0,
      items: [],
    };

    const report = compileComprehensiveProjectReport(
      emptyRequest,
      emptyExtraction,
      emptyGaps,
      emptyConflicts,
      emptyScope,
      null
    );

    assert.equal(report.extractionSummary.confirmedCount, 0);
    assert.equal(report.projectInfo.clientName, 'Unspecified Client');
    const json = generateReportJson(report);
    assert.ok(json.length > 0);
    const csv = generateRequirementsCsv(report);
    assert.ok(csv.startsWith('Requirement ID'));
    const doc = buildProjectReportPdf(report);
    assert.ok(doc.getNumberOfPages() >= 1);
  });

  it('11. preserves originalRequest and additionalContext immutability throughout compilation and export', () => {
    const request = createDummyRequest();
    Object.freeze(request);
    const extraction = createDummyExtraction();
    const gapSummary = createDummyGapSummary();
    const conflictSummary = createDummyConflictSummary();
    const scopeSummary = createDummyScopeSummary();

    const report = compileComprehensiveProjectReport(
      request,
      extraction,
      gapSummary,
      conflictSummary,
      scopeSummary,
      null
    );

    assert.equal(request.originalRequest, 'Must build web dashboard for dispatchers with CSV export. Budget is $40,000.');
    assert.equal(request.additionalContext, 'Launch target is Q3 2026.');
    assert.equal(report.projectInfo.originalRequest, request.originalRequest);
  });

  it('12. builds a Sign-Off PDF document and validates report before export', () => {
    const request = createDummyRequest();
    const extraction = createDummyExtraction();
    const gapSummary = createDummyGapSummary();
    const conflictSummary = createDummyConflictSummary();
    const scopeSummary = createDummyScopeSummary();

    const report = compileComprehensiveProjectReport(
      request,
      extraction,
      gapSummary,
      conflictSummary,
      scopeSummary,
      null
    );

    const validation = validateReportForExport(report);
    assert.equal(validation.valid, true);
    assert.equal(validation.errors.length, 0);

    const signOffDoc = buildSignOffPdf(report);
    assert.ok(signOffDoc);
    assert.ok(signOffDoc.getNumberOfPages() >= 1);
  });

  it('13. persists rejected sign-off state and signature cleanly', () => {
    const request = createDummyRequest();
    const signOff = {
      id: 'SIGNOFF-REJ-1',
      requestId: request.id,
      projectName: request.projectName,
      clientName: request.clientName,
      status: 'rejected' as const,
      reviewerName: 'Alex Rivera',
      reviewerRole: 'VP Product',
      signature: 'Alex Rivera',
      approvalDate: new Date().toISOString(),
      comments: 'Scope needs revision before approval.',
      reportVersion: 'v1.0.0',
      resolvedClarificationIds: [],
      reviewedRequirementIds: ['FR-1'],
      acceptedScopeItemIds: [],
      rejectedScopeItemIds: ['SCOPE-2'],
      disclaimer: 'Application-recorded approval.',
    };

    const updated = saveSignOffToRequest(request.id, signOff, [request]);
    assert.equal(updated[0].signOffRecord?.status, 'rejected');
    assert.equal(updated[0].signOffRecord?.signature, 'Alex Rivera');
    assert.deepEqual(updated[0].signOffRecord?.reviewedRequirementIds, ['FR-1']);
  });
});
