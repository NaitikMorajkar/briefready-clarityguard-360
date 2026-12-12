import { useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, FileText, RotateCcw, Save } from 'lucide-react';
import {
  createProjectRequestSchema,
  type CreateProjectRequestInput,
  type ProjectRequest,
  type WorkspaceView,
} from '../types/request';

interface NewRequestWorkspaceProps {
  onSaveRequest: (input: CreateProjectRequestInput) => ProjectRequest;
  onOpenRequest: (request: ProjectRequest) => void;
  onNavigate: (view: WorkspaceView) => void;
}

interface FormErrors {
  projectName?: string;
  clientName?: string;
  originalRequest?: string;
  additionalContext?: string;
}

export function NewRequestWorkspace({
  onSaveRequest,
  onOpenRequest,
  onNavigate,
}: NewRequestWorkspaceProps) {
  const [projectName, setProjectName] = useState('');
  const [clientName, setClientName] = useState('');
  const [originalRequest, setOriginalRequest] = useState('');
  const [additionalContext, setAdditionalContext] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savedRequest, setSavedRequest] = useState<ProjectRequest | null>(null);
  const submitLockRef = useRef(false);

  const handleClearForm = () => {
    setProjectName('');
    setClientName('');
    setOriginalRequest('');
    setAdditionalContext('');
    setErrors({});
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submitLockRef.current || isSubmitting) {
      return;
    }

    const validation = createProjectRequestSchema.safeParse({
      projectName,
      clientName,
      originalRequest,
      additionalContext,
    });

    if (!validation.success) {
      const nextErrors: FormErrors = {};
      for (const issue of validation.error.issues) {
        const field = issue.path[0];
        if (typeof field === 'string' && !(field in nextErrors)) {
          nextErrors[field as keyof FormErrors] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      const created = onSaveRequest({
        projectName,
        clientName,
        originalRequest,
        additionalContext,
      });

      setSavedRequest(created);
      handleClearForm();
    } finally {
      setIsSubmitting(false);
      submitLockRef.current = false;
    }
  };

  return (
    <div className="space-y-6">
      {/* Success Feedback Banner */}
      {savedRequest && (
        <div
          role="status"
          className="rounded-xl border border-teal-500/40 bg-teal-500/10 p-5"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 text-teal-400 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-teal-200">
                  Request saved — awaiting analysis
                </p>
                <p className="mt-0.5 text-xs text-slate-300">
                  <span className="font-medium text-slate-100">{savedRequest.projectName}</span>{' '}
                  recorded with ID{' '}
                  <span className="font-mono text-teal-300">{savedRequest.id}</span>.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onOpenRequest(savedRequest)}
                className="inline-flex min-h-[40px] items-center rounded-lg border border-teal-500/40 bg-[#0E1729] px-3.5 py-2 text-xs font-medium text-teal-200 transition-colors duration-150 hover:border-teal-400 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
              >
                Open Saved Request
              </button>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="inline-flex min-h-[40px] items-center rounded-lg bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors duration-150 hover:bg-teal-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
              >
                View Request History
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Intake Form */}
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6 sm:p-8">
        <div className="border-b border-slate-800 pb-5">
          <div className="flex items-center gap-2 text-xs font-medium text-teal-400">
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>Verbatim Intake Capture</span>
          </div>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-50">
            Create a New Project Request
          </h2>
          <p className="mt-1.5 text-sm text-slate-300">
            Capture the original client request before analysing its requirements.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* Project Name */}
            <div>
              <label
                htmlFor="project-name"
                className="block text-sm font-medium text-slate-200"
              >
                Project Name <span className="text-teal-400">*</span>
              </label>
              <input
                id="project-name"
                name="projectName"
                type="text"
                required
                value={projectName}
                onChange={(e) => {
                  setProjectName(e.target.value);
                  if (errors.projectName) {
                    setErrors((prev) => ({ ...prev, projectName: undefined }));
                  }
                }}
                placeholder="e.g. Client Onboarding Portal Redesign"
                aria-invalid={Boolean(errors.projectName)}
                aria-describedby={errors.projectName ? 'project-name-error' : undefined}
                className={`mt-2 block w-full min-h-[44px] rounded-lg border bg-[#080E1A] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:outline-none ${
                  errors.projectName
                    ? 'border-red-500/70 focus:border-red-400'
                    : 'border-slate-700 focus:border-teal-400'
                }`}
              />
              {errors.projectName && (
                <p id="project-name-error" className="mt-1.5 text-xs text-red-300">
                  {errors.projectName}
                </p>
              )}
            </div>

            {/* Client Name */}
            <div>
              <label
                htmlFor="client-name"
                className="block text-sm font-medium text-slate-200"
              >
                Client Name <span className="text-xs font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                id="client-name"
                name="clientName"
                type="text"
                value={clientName}
                onChange={(e) => {
                  setClientName(e.target.value);
                  if (errors.clientName) {
                    setErrors((prev) => ({ ...prev, clientName: undefined }));
                  }
                }}
                placeholder="e.g. Northstar Logistics"
                aria-invalid={Boolean(errors.clientName)}
                aria-describedby={errors.clientName ? 'client-name-error' : undefined}
                className={`mt-2 block w-full min-h-[44px] rounded-lg border bg-[#080E1A] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:outline-none ${
                  errors.clientName
                    ? 'border-red-500/70 focus:border-red-400'
                    : 'border-slate-700 focus:border-teal-400'
                }`}
              />
              {errors.clientName && (
                <p id="client-name-error" className="mt-1.5 text-xs text-red-300">
                  {errors.clientName}
                </p>
              )}
            </div>
          </div>

          {/* Original Client Request */}
          <div>
            <label
              htmlFor="original-request"
              className="block text-sm font-medium text-slate-200"
            >
              Original Client Request <span className="text-teal-400">*</span>
            </label>
            <p id="original-request-guidance" className="mt-1 text-xs leading-relaxed text-slate-400">
              Preserve the client&apos;s original wording exactly as received (emails, meeting
              notes, or RFP text). Do not rewrite or summarise the client&apos;s words—future
              ClarityGuard evidence tracing relies on the unedited source text.
            </p>
            <textarea
              id="original-request"
              name="originalRequest"
              required
              rows={8}
              value={originalRequest}
              onChange={(e) => {
                setOriginalRequest(e.target.value);
                if (errors.originalRequest) {
                  setErrors((prev) => ({ ...prev, originalRequest: undefined }));
                }
              }}
              placeholder="Paste or type the exact unedited request from the client..."
              aria-invalid={Boolean(errors.originalRequest)}
              aria-describedby={
                errors.originalRequest
                  ? 'original-request-guidance original-request-error'
                  : 'original-request-guidance'
              }
              className={`mt-2.5 block w-full rounded-lg border bg-[#080E1A] px-3.5 py-3 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 transition-colors focus:outline-none ${
                errors.originalRequest
                  ? 'border-red-500/70 focus:border-red-400'
                  : 'border-slate-700 focus:border-teal-400'
              }`}
            />
            {errors.originalRequest && (
              <p id="original-request-error" className="mt-1.5 text-xs text-red-300">
                {errors.originalRequest}
              </p>
            )}
          </div>

          {/* Additional Context */}
          <div>
            <label
              htmlFor="additional-context"
              className="block text-sm font-medium text-slate-200"
            >
              Additional Context{' '}
              <span className="text-xs font-normal text-slate-400">(Optional)</span>
            </label>
            <p id="additional-context-guidance" className="mt-1 text-xs text-slate-400">
              Record internal constraints, target launch windows, or stakeholder notes separate
              from the client&apos;s original statement.
            </p>
            <textarea
              id="additional-context"
              name="additionalContext"
              rows={4}
              value={additionalContext}
              onChange={(e) => setAdditionalContext(e.target.value)}
              placeholder="Optional delivery timeline, budget boundaries, or internal background..."
              aria-describedby="additional-context-guidance"
              className="mt-2.5 block w-full rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-3 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 transition-colors focus:border-teal-400 focus:outline-none"
            />
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-5">
            <p className="text-xs text-slate-400">
              Saved locally with status{' '}
              <span className="text-slate-200">Saved — awaiting analysis</span>. No AI call is
              triggered in Phase 2.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleClearForm}
                disabled={isSubmitting}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-700 bg-transparent px-4 py-2 text-sm font-medium text-slate-200 transition-colors duration-150 hover:border-slate-600 hover:text-white disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Clear Form</span>
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-teal-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors duration-150 hover:bg-teal-400 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{isSubmitting ? 'Saving' : 'Save Request'}</span>
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
