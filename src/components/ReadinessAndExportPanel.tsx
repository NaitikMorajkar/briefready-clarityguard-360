import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileCode,
  FileSpreadsheet,
  FileText,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { ComprehensiveProjectReport } from '../types/report';
import {
  downloadReportJson,
  downloadReportPdf,
  downloadRequirementsCsv,
} from '../lib/exportEngine';

interface ReadinessAndExportPanelProps {
  report: ComprehensiveProjectReport;
  onNavigateToReview?: () => void;
}

export function ReadinessAndExportPanel({
  report,
  onNavigateToReview,
}: ReadinessAndExportPanelProps) {
  const [downloadSuccessNotice, setDownloadSuccessNotice] = useState<string | null>(null);

  const handleDownloadPdf = () => {
    const ok = downloadReportPdf(report);
    if (ok) {
      showNotice('PDF Audit Report downloaded successfully.');
    }
  };

  const handleDownloadJson = () => {
    const ok = downloadReportJson(report);
    if (ok) {
      showNotice('Structured JSON data package downloaded successfully.');
    }
  };

  const handleDownloadCsv = () => {
    const ok = downloadRequirementsCsv(report);
    if (ok) {
      showNotice('Requirements CSV spreadsheet downloaded successfully.');
    }
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const showNotice = (msg: string) => {
    setDownloadSuccessNotice(msg);
    setTimeout(() => {
      setDownloadSuccessNotice(null);
    }, 4000);
  };

  const readiness = report.readiness;

  return (
    <div className="space-y-6">
      {/* Download Alert Notice */}
      {downloadSuccessNotice && (
        <div
          role="status"
          className="rounded-lg border border-teal-500/40 bg-teal-950/30 p-3.5 text-xs text-teal-200 flex items-center justify-between"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0" />
            <span>{downloadSuccessNotice}</span>
          </div>
        </div>
      )}

      {/* Module 5: Project Readiness Dashboard */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6 space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-teal-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-slate-50">
                ClarityGuard 360 · Project Readiness Dashboard
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Deterministic readiness gate evaluating scope boundary integrity, critical gaps, and formal client sign-off.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-bold uppercase tracking-wider ${
                readiness.readinessLevel === 'ready'
                  ? 'border-teal-500/40 bg-teal-500/15 text-teal-200'
                  : readiness.readinessLevel === 'caution'
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                    : 'border-red-500/40 bg-red-500/15 text-red-200'
              }`}
            >
              {readiness.readinessLevel === 'ready' ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-400" />
                  <span>Ready to Commit</span>
                </>
              ) : readiness.readinessLevel === 'caution' ? (
                <>
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                  <span>Caution · Action Required</span>
                </>
              ) : (
                <>
                  <AlertCircle className="h-3.5 w-3.5 text-red-400" />
                  <span>Blocked · Critical Risks</span>
                </>
              )}
            </span>
          </div>
        </div>

        {/* Readiness Meter & Score */}
        <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">
              Readiness Score: <span className="font-bold text-slate-100">{readiness.readinessScore}/100</span>
            </span>
            <span className="text-slate-400">
              {readiness.readinessLevel === 'ready'
                ? 'All critical conditions cleared'
                : readiness.readinessLevel === 'caution'
                  ? 'High severity items need resolution'
                  : 'Critical blockers must be resolved'}
            </span>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                readiness.readinessLevel === 'ready'
                  ? 'bg-teal-400'
                  : readiness.readinessLevel === 'caution'
                    ? 'bg-amber-400'
                    : 'bg-red-500'
              }`}
              style={{ width: `${readiness.readinessScore}%` }}
            />
          </div>
        </div>

        {/* Readiness Metrics Grid */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3">
            <p className="text-[11px] font-medium text-slate-400">Requirements</p>
            <p className="mt-1 font-display text-xl font-bold text-slate-100 tabular-nums">
              {readiness.totalExtractedRequirements}
            </p>
            <p className="text-[10px] text-teal-400">{readiness.confirmedRequirementsCount} confirmed</p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3">
            <p className="text-[11px] font-medium text-slate-400">Inferred Items</p>
            <p className="mt-1 font-display text-xl font-bold text-amber-200 tabular-nums">
              {readiness.inferredSuggestionsCount}
            </p>
            <p className="text-[10px] text-amber-400/80">Unapproved</p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3">
            <p className="text-[11px] font-medium text-slate-400">Critical Gaps</p>
            <p className="mt-1 font-display text-xl font-bold text-red-300 tabular-nums">
              {readiness.criticalGapsCount}
            </p>
            <p className="text-[10px] text-red-400">Blockers</p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3">
            <p className="text-[11px] font-medium text-slate-400">Conflicts</p>
            <p className="mt-1 font-display text-xl font-bold text-red-300 tabular-nums">
              {readiness.unresolvedConflictsCount}
            </p>
            <p className="text-[10px] text-red-400">Contradictions</p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3">
            <p className="text-[11px] font-medium text-slate-400">Creep Risks</p>
            <p className="mt-1 font-display text-xl font-bold text-purple-200 tabular-nums">
              {readiness.scopeCreepRisksCount}
            </p>
            <p className="text-[10px] text-purple-400">Undefined scope</p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3">
            <p className="text-[11px] font-medium text-slate-400">Sign-Off Status</p>
            <p className="mt-1 font-display text-sm font-bold text-slate-100 truncate">
              {readiness.approvalStatus === 'approved'
                ? 'Approved'
                : readiness.approvalStatus === 'changes_requested'
                  ? 'Changes Req.'
                  : 'Pending'}
            </p>
            <p className="text-[10px] text-slate-400">
              {report.signOffRecord?.reviewerName ? 'Recorded' : 'Unsigned'}
            </p>
          </div>
        </div>

        {/* Readiness Reasons & Blockers */}
        <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-4 space-y-2">
          <p className="text-xs font-semibold text-slate-300">
            Readiness Findings & Action Items
          </p>
          <ul className="space-y-1.5 text-xs text-slate-400">
            {readiness.readinessReasons.map((reason) => (
              <li key={reason} className="flex items-start gap-2">
                <span className="text-teal-400 mt-0.5">•</span>
                <span className="leading-relaxed">{reason}</span>
              </li>
            ))}
          </ul>

          {onNavigateToReview && readiness.readinessLevel !== 'ready' && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onNavigateToReview}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300 hover:text-teal-200"
              >
                <span>Resolve questions and record sign-off</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Module 2: Export Center */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6 space-y-4">
        <div>
          <div className="flex items-center gap-2">
            <Download className="h-5 w-5 text-teal-400" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-slate-50">
              Export Center
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Generate and download professional artifacts for stakeholder reviews, contractual SOW attachments, or developer backlog handoffs. All exports work deterministically offline without AI API calls.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Card 1: PDF Audit Report */}
          <div className="rounded-xl border border-slate-800 bg-[#080E1A] p-4 flex flex-col justify-between space-y-4 hover:border-teal-500/40 transition-colors">
            <div className="space-y-2">
              <div className="inline-flex rounded-lg bg-teal-500/10 p-2 text-teal-400">
                <FileText className="h-5 w-5" />
              </div>
              <h4 className="font-display text-sm font-semibold text-slate-100">
                Professional PDF Report
              </h4>
              <p className="text-xs leading-relaxed text-slate-400">
                Formatted multi-page document with project summary, confirmed deliverables, gap analysis, and formal sign-off record.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg bg-teal-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-teal-400 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download PDF</span>
            </button>
          </div>

          {/* Card 2: JSON Data Package */}
          <div className="rounded-xl border border-slate-800 bg-[#080E1A] p-4 flex flex-col justify-between space-y-4 hover:border-teal-500/40 transition-colors">
            <div className="space-y-2">
              <div className="inline-flex rounded-lg bg-teal-500/10 p-2 text-teal-400">
                <FileCode className="h-5 w-5" />
              </div>
              <h4 className="font-display text-sm font-semibold text-slate-100">
                Structured JSON Package
              </h4>
              <p className="text-xs leading-relaxed text-slate-400">
                Complete machine-readable JSON containing full extraction evidence, gap radar items, conflicts, and sign-off records.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 hover:text-white transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
          </div>

          {/* Card 3: Requirements CSV */}
          <div className="rounded-xl border border-slate-800 bg-[#080E1A] p-4 flex flex-col justify-between space-y-4 hover:border-teal-500/40 transition-colors">
            <div className="space-y-2">
              <div className="inline-flex rounded-lg bg-teal-500/10 p-2 text-teal-400">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <h4 className="font-display text-sm font-semibold text-slate-100">
                Requirements CSV Matrix
              </h4>
              <p className="text-xs leading-relaxed text-slate-400">
                Spreadsheet-ready CSV table listing requirement IDs, categories, verbatim quotes, epistemic statuses, and scope classes.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 hover:text-white transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>

          {/* Card 4: Print Layout */}
          <div className="rounded-xl border border-slate-800 bg-[#080E1A] p-4 flex flex-col justify-between space-y-4 hover:border-teal-500/40 transition-colors">
            <div className="space-y-2">
              <div className="inline-flex rounded-lg bg-teal-500/10 p-2 text-teal-400">
                <Printer className="h-5 w-5" />
              </div>
              <h4 className="font-display text-sm font-semibold text-slate-100">
                Print-Ready Audit Layout
              </h4>
              <p className="text-xs leading-relaxed text-slate-400">
                Format the report for printer or browser &ldquo;Save as PDF&rdquo; with clean page margins and professional typography.
              </p>
            </div>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 hover:text-white transition-colors"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Report</span>
            </button>
          </div>
        </div>
      </section>

      {/* Module 1: Comprehensive Project Report Preview */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6 space-y-5 print:border-none print:p-0">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-50">
              Comprehensive Audit Report Preview
            </h3>
            <p className="text-xs text-slate-400">
              Report ID: {report.reportMetadata.reportId} · Version: {report.reportMetadata.reportVersion}
            </p>
          </div>
          <span className="text-xs text-slate-400 font-mono">
            {new Date(report.reportMetadata.generatedAt).toLocaleDateString()}
          </span>
        </div>

        {/* Report Overview Box */}
        <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-slate-400">Project:</span>{' '}
              <span className="font-semibold text-slate-200">{report.projectInfo.projectName}</span>
            </div>
            <div>
              <span className="text-slate-400">Client:</span>{' '}
              <span className="font-semibold text-slate-200">{report.projectInfo.clientName}</span>
            </div>
            <div>
              <span className="text-slate-400">Sign-Off Status:</span>{' '}
              <span className="font-semibold text-teal-300 uppercase">
                {report.readiness.approvalStatus.replace('_', ' ')}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Reviewer:</span>{' '}
              <span className="font-semibold text-slate-200">
                {report.signOffRecord?.reviewerName || 'Unassigned'}
              </span>
            </div>
          </div>
        </div>

        {/* Verbatim Request Preview */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-slate-300">Original Intake Brief (Verbatim)</p>
          <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3 text-xs leading-relaxed text-slate-300 whitespace-pre-wrap">
            {report.projectInfo.originalRequest}
          </div>
        </div>

        {report.projectInfo.additionalContext && (
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-slate-300">Additional Context (Verbatim)</p>
            <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3 text-xs leading-relaxed text-slate-300 whitespace-pre-wrap">
              {report.projectInfo.additionalContext}
            </div>
          </div>
        )}

        {/* Confirmed Requirements List */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-teal-300">
            Confirmed Requirements ({report.extractionSummary.confirmedCount})
          </p>
          <div className="space-y-2">
            {report.extractionSummary.confirmedRequirements.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-teal-500/20 bg-teal-950/10 p-3 text-xs space-y-1"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-teal-400">{item.id}</span>
                  <span className="font-semibold text-slate-200">{item.category.replace('_', ' ')}</span>
                </div>
                <p className="text-slate-300">{item.description}</p>
              </div>
            ))}
            {report.extractionSummary.confirmedCount > 5 && (
              <p className="text-[11px] text-slate-500 italic">
                + {report.extractionSummary.confirmedCount - 5} more confirmed requirements included in export
              </p>
            )}
          </div>
        </div>

        {/* Report Disclaimer */}
        <div className="rounded-lg border border-slate-800/80 bg-[#080E1A] p-3 text-[11px] text-slate-500 leading-relaxed">
          {report.reportMetadata.disclaimer}
        </div>
      </section>
    </div>
  );
}
