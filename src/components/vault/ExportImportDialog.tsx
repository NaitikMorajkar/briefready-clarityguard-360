import { useState, useCallback } from 'react';
import { AlertCircle, ArrowRight, Copy, Download, FileText, Upload, X } from 'lucide-react';
import type { ProjectRequest } from '../../types/request';
import {
  exportLocalVaultProject,
  importLocalVaultProject,
} from '../../lib/localVault';

interface ExportImportDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectName: string;
}

export function ExportImportDialog({
  open,
  onClose,
  projectId,
  projectName,
}: ExportImportDialogProps) {
  const [activeTab, setActiveTab] = useState<'export' | 'import'>('export');
  const [exportJson, setExportJson] = useState<string | null>(null);
  const [importJson, setImportJson] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);

  const handleExport = useCallback(() => {
    setLocalError(null);
    setLocalSuccess(null);
    try {
      const result = exportLocalVaultProject(projectId);
      if (result.ok) {
        setExportJson(result.data);
        setLocalSuccess('Project exported successfully. Copy the JSON below or use Download.');
      } else {
        setLocalError(result.error);
      }
    } catch {
      setLocalError('Failed to export project.');
    }
  }, [projectId]);

  const handleCopy = useCallback(() => {
    if (!exportJson) return;
    navigator.clipboard.writeText(exportJson).then(() => {
      setLocalSuccess('JSON copied to clipboard.');
    });
  }, [exportJson]);

  const handleDownload = useCallback(() => {
    if (!exportJson) return;
    const blob = new Blob([exportJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectName.replace(/[^a-z0-9]/gi, '_')}_briefready.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setLocalSuccess('Project exported as JSON file.');
  }, [exportJson, projectName]);

  const handleImportFile = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        const content = e.target?.result as string;
        setImportJson(content);
        processImport(content);
      };
      reader.readAsText(file);
    },
    []
  );

  const handleImportText = useCallback(
    (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      setImportJson(event.target.value);
      processImport(event.target.value);
    },
    []
  );

  const processImport = useCallback(
    (jsonData: string) => {
      setLocalError(null);
      setLocalSuccess(null);
      if (!jsonData.trim()) return;
      try {
        const result = importLocalVaultProject(jsonData);
        if (result.ok) {
          setLocalSuccess(`Project "${result.project.projectName}" imported successfully.`);
        } else {
          setLocalError(result.error);
        }
      } catch {
        setLocalError('Failed to import project.');
      }
    },
    []
  );

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-2xl rounded-2xl border border-slate-800 bg-[#0E1729] p-6 shadow-2xl">
        <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-4 mb-6">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-50">
              {activeTab === 'export' ? 'Export Project' : 'Import Project'}
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              {activeTab === 'export'
                ? 'Export your project as a JSON file for backup or sharing.'
                : 'Import a previously exported BriefReady project from JSON.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex gap-2 mb-6">
          <button
            type="button"
            onClick={() => setActiveTab('export')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === 'export'
                ? 'bg-teal-500 text-slate-950'
                : 'border border-slate-700 bg-transparent text-slate-300 hover:text-white hover:border-slate-600'
            }`}
          >
            Export
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === 'import'
                ? 'bg-teal-500 text-slate-950'
                : 'border border-slate-700 bg-transparent text-slate-300 hover:text-white hover:border-slate-600'
            }`}
          >
            Import
          </button>
        </div>

        {activeTab === 'export' ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3">
              <p className="text-[10px] font-medium text-slate-400 mb-2">
                Export JSON ({projectName})
              </p>
              <div className="flex items-center gap-2">
                <textarea
                  value={exportJson ?? ''}
                  readOnly
                  rows={8}
                  className="w-full font-mono text-xs text-slate-300 bg-transparent p-3 border-none resize-none focus:outline-none"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    disabled={!exportJson}
                    className="min-h-[36px] rounded-lg border border-slate-700 bg-transparent px-3 py-1.5 text-xs font-medium text-teal-400 hover:border-teal-500 hover:text-teal-300 disabled:opacity-50"
                  >
                    <Copy className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    disabled={!exportJson}
                    className="min-h-[36px] rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                    Download JSON
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-3">
              <p className="text-[10px] font-medium text-slate-400 mb-2">
                Import JSON
              </p>
              <textarea
                value={importJson}
                onChange={handleImportText}
                rows={8}
                placeholder="Paste JSON export here..."
                className="w-full font-mono text-xs text-slate-300 bg-transparent p-3 border border-slate-700 focus:border-teal-500 focus:outline-none resize-none"
              />
            </div>

            <div className="border border-slate-800 rounded-lg p-3">
              <label className="block text-[10px] font-medium text-slate-400 mb-2">
                Or select a JSON file
              </label>
              <input
                type="file"
                accept=".json"
                onChange={handleImportFile}
                className="w-full text-xs text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-teal-500 file:text-slate-950 hover:file:bg-teal-400"
              />
            </div>
          </div>
        )}

        {localError && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3">
            <p className="text-xs text-red-200 flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
              {localError}
            </p>
          </div>
        )}

        {localSuccess && (
          <div className="rounded-lg border border-teal-500/40 bg-teal-500/10 p-3">
            <p className="text-xs text-teal-200 flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              {localSuccess}
            </p>
          </div>
        )}

        <div className="flex justify-end pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-lg border border-slate-700 bg-transparent px-4 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 hover:border-slate-600"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
