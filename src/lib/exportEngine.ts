import { jsPDF } from 'jspdf';
import type { ComprehensiveProjectReport } from '../types/report';
import type { ExtractedItem } from '../types/request';

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 40) || 'Project';
}

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) {
    return '';
  }
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateReportJson(report: ComprehensiveProjectReport): string {
  return JSON.stringify(report, null, 2);
}

export function generateRequirementsCsv(report: ComprehensiveProjectReport): string {
  const headers = [
    'Requirement ID',
    'Category',
    'Epistemic Status',
    'Description',
    'Source Quote',
    'Source Type',
    'Confidence',
    'Scope Classification',
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(',')];

  // Helper map from scope items for classification
  const scopeMap = new Map<string, string>();
  for (const item of report.scopeAnalysis.items) {
    scopeMap.set(item.id, item.classification);
  }

  const allItems: ExtractedItem[] = [
    ...report.extractionSummary.confirmedRequirements,
    ...report.extractionSummary.inferredSuggestions,
  ];

  for (const item of allItems) {
    const scopeClass =
      scopeMap.get(`SCOPE-IN-${item.id}`) ||
      scopeMap.get(`SCOPE-UNCERTAIN-${item.id}`) ||
      scopeMap.get(`SCOPE-UNCONFIRMED-${item.id}`) ||
      (item.epistemicStatus === 'explicit' ? 'in_scope' : 'needs_clarification');

    const row = [
      item.id,
      item.category,
      item.epistemicStatus === 'explicit' ? 'Explicit Confirmed' : 'Inferred Suggestion',
      item.description,
      item.sourceQuote ?? '',
      item.sourceType ?? '',
      item.confidence ?? 'unspecified',
      scopeClass,
    ];
    rows.push(row.map(escapeCsvCell).join(','));
  }

  return rows.join('\r\n');
}

export function downloadBlob(content: string | Blob, filename: string, mimeType: string): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  try {
    const blob =
      content instanceof Blob
        ? content
        : new Blob([content], { type: `${mimeType};charset=utf-8;` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

export function downloadReportJson(report: ComprehensiveProjectReport): boolean {
  const json = generateReportJson(report);
  const filename = `BriefReady-${sanitizeFilename(report.projectInfo.projectName)}-${report.reportMetadata.reportVersion}.json`;
  return downloadBlob(json, filename, 'application/json');
}

export function downloadRequirementsCsv(report: ComprehensiveProjectReport): boolean {
  const csv = generateRequirementsCsv(report);
  const filename = `BriefReady-Requirements-${sanitizeFilename(report.projectInfo.projectName)}.csv`;
  return downloadBlob(csv, filename, 'text/csv');
}

export function buildProjectReportPdf(report: ComprehensiveProjectReport): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - margin - 20) {
      doc.addPage();
      y = margin;
      drawHeaderFooter();
    }
  };

  const drawHeaderFooter = () => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(140, 150, 165);
    doc.text('BriefReady (ClarityGuard 360) · Project Readiness Audit', margin, 25);
    doc.text(`Version: ${report.reportMetadata.reportVersion}`, pageWidth - margin - 60, 25);
    doc.setDrawColor(220, 225, 235);
    doc.line(margin, 28, pageWidth - margin, 28);
  };

  // --- Title & Header ---
  drawHeaderFooter();
  y += 20;

  // Title Box
  doc.setFillColor(14, 23, 41); // Deep Navy #0E1729
  doc.roundedRect(margin, y, contentWidth, 68, 6, 6, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text('BRIEFREADY · AUDIT & READINESS REPORT', margin + 14, y + 26);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(20, 184, 166); // Teal #14B8A6
  doc.text('ClarityGuard 360 · Evidence-Grounded Scope Verification', margin + 14, y + 42);

  doc.setFontSize(8);
  doc.setTextColor(180, 190, 205);
  doc.text(`Generated: ${new Date(report.reportMetadata.generatedAt).toLocaleString()}`, margin + 14, y + 56);
  doc.text(`Report ID: ${report.reportMetadata.reportId}`, pageWidth - margin - 150, y + 56);

  y += 82;

  // --- Project Metadata Card ---
  checkPageBreak(70);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 54, 4, 4, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`Project: ${report.projectInfo.projectName}`, margin + 12, y + 18);
  doc.text(`Client: ${report.projectInfo.clientName}`, margin + 12, y + 34);

  const statusLabel =
    report.readiness.approvalStatus === 'approved'
      ? 'APPROVED'
      : report.readiness.approvalStatus === 'changes_requested'
        ? 'CHANGES REQUESTED'
        : 'PENDING REVIEW';
  doc.text(`Approval Status: ${statusLabel}`, pageWidth / 2 + 10, y + 18);
  doc.text(`Readiness Level: ${report.readiness.readinessLevel.toUpperCase()} (${report.readiness.readinessScore}/100)`, pageWidth / 2 + 10, y + 34);

  y += 66;

  // --- Executive Readiness Summary ---
  checkPageBreak(85);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(14, 23, 41);
  doc.text('1. Project Readiness Summary', margin, y);
  y += 14;

  const boxW = (contentWidth - 18) / 4;
  const metrics = [
    { label: 'Confirmed Evidence', value: String(report.readiness.confirmedRequirementsCount), color: [20, 184, 166] },
    { label: 'Inferred Items', value: String(report.readiness.inferredSuggestionsCount), color: [245, 158, 11] },
    { label: 'Critical Gaps', value: String(report.readiness.criticalGapsCount), color: [239, 68, 68] },
    { label: 'Conflicts Detected', value: String(report.readiness.unresolvedConflictsCount), color: [239, 68, 68] },
  ];

  for (let i = 0; i < metrics.length; i++) {
    const bx = margin + i * (boxW + 6);
    doc.setFillColor(245, 247, 250);
    doc.setDrawColor(220, 225, 235);
    doc.roundedRect(bx, y, boxW, 46, 4, 4, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    const m = metrics[i];
    doc.setTextColor(m.color[0], m.color[1], m.color[2]);
    doc.text(m.value, bx + 10, y + 22);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(m.label, bx + 10, y + 38);
  }

  y += 56;

  // --- Section 2: Original Client Brief ---
  checkPageBreak(80);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(14, 23, 41);
  doc.text('2. Verbatim Client Brief (Unedited Intake)', margin, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);

  const originalLines = doc.splitTextToSize(report.projectInfo.originalRequest, contentWidth - 16);
  const origBoxHeight = Math.min(120, originalLines.length * 12 + 14);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, origBoxHeight, 4, 4, 'FD');
  doc.text(originalLines.slice(0, 9), margin + 8, y + 14);

  y += origBoxHeight + 16;

  // --- Section 3: Confirmed Scope & Deliverables ---
  checkPageBreak(60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(14, 23, 41);
  doc.text(`3. Confirmed Requirements & Deliverables (${report.extractionSummary.confirmedCount})`, margin, y);
  y += 14;

  doc.setFontSize(8);
  for (const item of report.extractionSummary.confirmedRequirements.slice(0, 15)) {
    checkPageBreak(36);
    doc.setFillColor(240, 253, 250);
    doc.setDrawColor(204, 251, 241);
    doc.roundedRect(margin, y, contentWidth, 30, 3, 3, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 118, 110);
    doc.text(`${item.id} · ${item.category.toUpperCase()}`, margin + 8, y + 11);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    const desc = item.description.length > 80 ? `${item.description.substring(0, 80)}...` : item.description;
    doc.text(desc, margin + 8, y + 22);

    if (item.sourceQuote) {
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(100, 116, 139);
      const quote = `Quote: "${item.sourceQuote.substring(0, 50)}${item.sourceQuote.length > 50 ? '...' : ''}"`;
      doc.text(quote, pageWidth - margin - 220, y + 11);
    }

    y += 34;
  }

  // --- Section 4: Inferred Suggestions & Observations ---
  if (report.extractionSummary.inferredSuggestions.length > 0) {
    checkPageBreak(50);
    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(14, 23, 41);
    doc.text(`4. Inferred Suggestions & Observations (${report.extractionSummary.inferredCount})`, margin, y);
    y += 14;

    doc.setFontSize(8);
    for (const item of report.extractionSummary.inferredSuggestions.slice(0, 8)) {
      checkPageBreak(30);
      doc.setFillColor(254, 252, 232);
      doc.setDrawColor(254, 240, 138);
      doc.roundedRect(margin, y, contentWidth, 26, 3, 3, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(180, 83, 9);
      doc.text(`${item.id} · INFERRED SUGGESTION (UNCONFIRMED)`, margin + 8, y + 11);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(item.description.substring(0, 95), margin + 8, y + 20);

      y += 30;
    }
  }

  // --- Section 5: Gap Radar & Scope Risks ---
  checkPageBreak(60);
  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(14, 23, 41);
  doc.text(`5. Gap Radar & Boundary Analysis (${report.gapAnalysis.totalGaps} Gaps, ${report.scopeAnalysis.scopeCreepRiskCount} Creep Risks)`, margin, y);
  y += 14;

  for (const gap of report.gapAnalysis.gaps.slice(0, 8)) {
    checkPageBreak(38);
    doc.setFillColor(gap.severity === 'critical' ? 254 : 248, gap.severity === 'critical' ? 242 : 250, gap.severity === 'critical' ? 242 : 252);
    doc.setDrawColor(gap.severity === 'critical' ? 254 : 226, gap.severity === 'critical' ? 202 : 232, gap.severity === 'critical' ? 202 : 240);
    doc.roundedRect(margin, y, contentWidth, 32, 3, 3, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(gap.severity === 'critical' ? 185 : 30, gap.severity === 'critical' ? 28 : 41, gap.severity === 'critical' ? 28 : 59);
    doc.text(`[${gap.severity.toUpperCase()}] ${gap.id} · ${gap.category.toUpperCase()} GAP`, margin + 8, y + 11);

    const actionText = gap.clarificationQuestions[0] || gap.title;
    doc.text(`Action: ${actionText.substring(0, 90)}`, margin + 8, y + 23);

    y += 36;
  }

  // --- Section 6: Client Review & Sign-Off Record ---
  checkPageBreak(120);
  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(14, 23, 41);
  doc.text('6. Client Review & Formal Sign-Off Record', margin, y);
  y += 14;

  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, contentWidth, 90, 4, 4, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`Recorded Status: ${statusLabel}`, margin + 12, y + 18);
  doc.text(`Reviewer: ${report.signOffRecord?.reviewerName || 'Unassigned Reviewer'}`, margin + 12, y + 32);
  doc.text(`Role / Title: ${report.signOffRecord?.reviewerRole || 'Stakeholder'}`, margin + 12, y + 46);

  doc.text(`Approval Date: ${report.signOffRecord ? new Date(report.signOffRecord.approvalDate).toLocaleString() : 'Not Yet Recorded'}`, pageWidth / 2 + 10, y + 18);
  doc.text(`Report Version: ${report.reportMetadata.reportVersion}`, pageWidth / 2 + 10, y + 32);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const disclaimerLines = doc.splitTextToSize(report.reportMetadata.disclaimer, contentWidth - 24);
  doc.text(disclaimerLines, margin + 12, y + 64);

  y += 100;

  // Add Page Numbers on all pages
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin - 50, pageHeight - 16);
  }

  return doc;
}

export function validateReportForExport(report: ComprehensiveProjectReport): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!report.projectInfo?.projectName?.trim()) {
    errors.push('Project name is missing.');
  }
  if (!report.projectInfo?.requestId?.trim()) {
    errors.push('Request ID is missing.');
  }
  if (typeof report.projectInfo?.originalRequest !== 'string') {
    errors.push('Original client request is missing.');
  }
  if (!report.reportMetadata?.generatedAt) {
    errors.push('Report generation timestamp is missing.');
  }
  return {
    valid: errors.length === 0,
    errors,
  };
}

export function downloadReportPdf(report: ComprehensiveProjectReport): boolean {
  try {
    const validation = validateReportForExport(report);
    if (!validation.valid) {
      return false;
    }
    const doc = buildProjectReportPdf(report);
    const filename = `BriefReady-Audit-Report-${sanitizeFilename(report.projectInfo.projectName)}.pdf`;
    doc.save(filename);
    return true;
  } catch {
    return false;
  }
}

export function buildSignOffPdf(report: ComprehensiveProjectReport): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;
  let y = 50;

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - 50) {
      doc.addPage();
      y = 50;
    }
  };

  // Header
  doc.setFillColor(14, 23, 41);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setTextColor(45, 212, 191);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('BRIEFREADY · CLARITYGUARD 360', margin, 28);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text('Formal Client Sign-Off Document', margin, 52);

  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Project: ${report.projectInfo.projectName}  |  Client: ${report.projectInfo.clientName || 'N/A'}  |  Generated: ${new Date(report.reportMetadata.generatedAt).toLocaleDateString()}`,
    margin,
    72
  );

  y = 110;

  // Approval Status Banner
  const signOff = report.signOffRecord;
  const statusLabel =
    signOff?.status === 'approved'
      ? 'APPROVED'
      : signOff?.status === 'rejected'
        ? 'REJECTED'
        : signOff?.status === 'changes_requested'
          ? 'CHANGES REQUESTED'
          : 'PENDING APPROVAL';

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, contentWidth, 44, 4, 4, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(14, 23, 41);
  doc.text(`Approval Status: ${statusLabel}`, margin + 12, y + 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Representative: ${signOff?.reviewerName || 'Pending'} (${signOff?.reviewerRole || 'Client Representative'})  |  Date: ${signOff?.approvalDate ? new Date(signOff.approvalDate).toLocaleDateString() : 'Pending'}`,
    margin + 12,
    y + 34
  );
  y += 60;

  // Approved Deliverables & Confirmed Requirements
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(14, 23, 41);
  doc.text(`1. Confirmed Requirements & Deliverables (${report.extractionSummary.confirmedCount})`, margin, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  const confirmed = report.extractionSummary.confirmedRequirements.slice(0, 12);
  if (confirmed.length === 0) {
    doc.text('No confirmed requirements recorded.', margin + 8, y);
    y += 14;
  } else {
    for (const item of confirmed) {
      checkPageBreak(18);
      const line = `• [${item.category}] ${item.description.substring(0, 95)}`;
      doc.text(line, margin + 8, y);
      y += 13;
    }
  }
  y += 8;

  // Explicit Exclusions
  checkPageBreak(40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(14, 23, 41);
  const explicitExclusions = report.scopeAnalysis.items.filter(
    (item) => item.classification === 'out_of_scope'
  );
  doc.text(`2. Explicit Exclusions (${explicitExclusions.length})`, margin, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  if (explicitExclusions.length === 0) {
    doc.text('No explicit exclusions recorded.', margin + 8, y);
    y += 14;
  } else {
    for (const excl of explicitExclusions.slice(0, 8)) {
      checkPageBreak(18);
      doc.text(`• ${excl.title}: ${excl.description.substring(0, 85)}`, margin + 8, y);
      y += 13;
    }
  }
  y += 8;

  // Outstanding Clarifications & Risks
  checkPageBreak(40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(14, 23, 41);
  doc.text(`3. Outstanding Risks & Clarifications (${report.readiness.outstandingClarificationsCount} open)`, margin, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Critical Gaps: ${report.readiness.criticalGapsCount}  |  Unresolved Conflicts: ${report.readiness.unresolvedConflictsCount}  |  Scope Creep Risks: ${report.readiness.scopeCreepRisksCount}`,
    margin + 8,
    y
  );
  y += 18;

  // Scope Change Policy
  checkPageBreak(50);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(14, 23, 41);
  doc.text('4. Scope Change Policy', margin, y);
  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const policyLines = doc.splitTextToSize(
    'Any additions, modifications, or inferred suggestions not explicitly confirmed in Section 1 require a formal Change Request with updated timeline and budget impact assessment prior to implementation.',
    contentWidth - 16
  );
  doc.text(policyLines, margin + 8, y);
  y += policyLines.length * 11 + 14;

  // Signature Block
  checkPageBreak(70);
  doc.setDrawColor(148, 163, 184);
  doc.roundedRect(margin, y, contentWidth, 58, 4, 4, 'D');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(14, 23, 41);
  doc.text('Client Representative Signature:', margin + 12, y + 18);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(11);
  doc.text(signOff?.signature || signOff?.reviewerName || '____________________________', margin + 175, y + 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Comments: ${signOff?.comments ? signOff.comments.substring(0, 100) : 'None'}`,
    margin + 12,
    y + 38
  );

  // Page numbers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin - 50, pageHeight - 16);
  }

  return doc;
}

export function downloadSignOffPdf(report: ComprehensiveProjectReport): boolean {
  try {
    const validation = validateReportForExport(report);
    if (!validation.valid) {
      return false;
    }
    const doc = buildSignOffPdf(report);
    const filename = `BriefReady-SignOff-${sanitizeFilename(report.projectInfo.projectName)}.pdf`;
    doc.save(filename);
    return true;
  } catch {
    return false;
  }
}
