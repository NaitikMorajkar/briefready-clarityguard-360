import {
  ArrowRight,
  Clock,
  FolderOpen,
  Plus,
  Trash2,
  Edit3,
  FileText,
} from 'lucide-react';
import { useState, useCallback, useEffect } from 'react';
import type { VaultProjectListItem, VaultProject } from '../../../shared/vault';
import { useAuth } from '../auth/AuthProvider';
import {
  vaultListProjects,
  vaultGetProject,
  vaultDeleteProject,
  type VaultApiOptions,
} from '../../lib/vault';

interface MyProjectsProps {
  onOpenProject: (project: VaultProject) => void;
  onSaveNewProject: () => void;
}

export function MyProjects({ onOpenProject, onSaveNewProject }: MyProjectsProps) {
  const { state, refreshSession } = useAuth();
  const accessToken = state.status === 'authenticated' ? state.session.accessToken : null;

  const [projects, setProjects] = useState<VaultProjectListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const vaultOptions: VaultApiOptions = {
    accessToken,
    fetchFn: fetch,
  };

  const loadProjects = useCallback(async () => {
    if (!accessToken) {
      setProjects([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const result = await vaultListProjects(vaultOptions);
      if (result.ok) {
        setProjects(result.projects);
      } else {
        setError(result.error.message);
        if (result.error.code === 'SESSION_EXPIRED') {
          await refreshSession();
        }
      }
    } catch {
      setError('Failed to load projects.');
    } finally {
      setIsLoading(false);
    }
  }, [accessToken, refreshSession]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleOpenProject = useCallback(
    async (projectId: string) => {
      setIsLoading(true);
      try {
        const result = await vaultGetProject(projectId, vaultOptions);
        if (result.ok) {
          onOpenProject(result.project);
        } else {
          setError(result.error.message ?? 'Failed to open project.');
          setIsLoading(false);
        }
      } catch {
        setError('Failed to open project.');
        setIsLoading(false);
      }
    },
    [vaultOptions, onOpenProject]
  );

  const handleDeleteProject = useCallback(
    async (projectId: string) => {
      if (!window.confirm('Are you sure you want to delete this project? This cannot be undone.')) {
        return;
      }

      setIsLoading(true);
      try {
        const result = await vaultDeleteProject(projectId, vaultOptions);
        if (result.ok) {
          setProjects((prev) => prev.filter((p) => p.id !== projectId));
        } else {
          setError(result.error.message ?? 'Failed to delete project.');
        }
      } catch {
        setError('Failed to delete project.');
      } finally {
        setIsLoading(false);
      }
    },
    [vaultOptions]
  );

  if (isLoading) {
    return (
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-16 text-center">
        <p className="text-sm text-slate-400">Loading projects...</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-8 text-center">
        <p className="text-sm text-red-300">{error}</p>
        <button
          type="button"
          onClick={loadProjects}
          className="mt-4 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-transparent px-3 py-1.5 text-xs font-medium text-teal-400 hover:border-teal-500 hover:text-teal-300"
        >
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Try again</span>
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-50 sm:text-2xl">
            My Projects
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Your saved project briefs in the Project Vault.
          </p>
        </div>
        <button
          type="button"
          onClick={onSaveNewProject}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Save New Project</span>
        </button>
      </div>

      {projects.length === 0 ? (
        <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-12 text-center">
          <FolderOpen className="h-12 w-12 text-slate-600 mx-auto mb-3" aria-hidden="true" />
          <h3 className="font-medium text-slate-200 mb-1">No saved projects yet</h3>
          <p className="text-xs text-slate-400 max-w-xs mx-auto">
            Save your analyzed projects here to access them from any device.
            Projects are private to your account.
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={onSaveNewProject}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create your first project</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onOpen={handleOpenProject}
              onDelete={handleDeleteProject}
            />
          ))}
        </div>
      )}
    </section>
  );
}

interface ProjectCardProps {
  project: VaultProjectListItem;
  onOpen: (projectId: string) => void;
  onDelete: (projectId: string) => void;
}

function formatDate(isoString: string): string {
  return new Date(isoString).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function ProjectCard({
  project,
  onOpen,
  onDelete,
}: ProjectCardProps) {
  return (
    <article className="rounded-xl border border-slate-800 bg-[#0E1729] p-5 hover:border-slate-600 transition-colors duration-150 group">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-teal-400 shrink-0" aria-hidden="true" />
          <h3 className="font-medium text-slate-100 truncate min-w-0">
            {project.projectName}
          </h3>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(project.id);
          }}
          aria-label="Delete project"
          className="rounded-lg p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {project.clientName && (
        <p className="text-[10px] text-slate-500 truncate mb-3">
          {project.clientName}
        </p>
      )}

      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 mb-3">
        <span>
          <Clock className="h-3 w-3 mr-1" aria-hidden="true" />
          {formatDate(project.createdAt)}
        </span>
        <span className="font-medium text-slate-300">
          {project.status}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onOpen(project.id)}
          className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#080E1A] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-teal-500 hover:text-teal-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
        >
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Open</span>
        </button>
      </div>
    </article>
  );
}
