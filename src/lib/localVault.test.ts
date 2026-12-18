import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  loadLocalVaultProjects,
  saveLocalVaultProject,
  getLocalVaultProject,
  renameLocalVaultProject,
  deleteLocalVaultProject,
  exportLocalVaultProject,
  importLocalVaultProject,
  type SaveProjectInput,
  type RenameProjectInput,
} from './localVault';
import { persistRequests } from './storage';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

if (typeof globalThis.window === 'undefined') {
  (globalThis as unknown as { window: { localStorage: Storage } }).window = {
    localStorage: createMemoryStorage(),
  };
}

function clearStorage(): void {
  window.localStorage.clear();
  persistRequests([], window.localStorage);
}

const saveInput: SaveProjectInput = {
  projectName: 'Test Project',
  clientName: 'Acme Corp',
  originalRequest: 'Build a login page',
  additionalContext: 'Use React and Node.js',
  status: 'Requirements extracted',
  extraction: null,
  signOffRecord: null,
  approvedScenario: null,
};

describe('Local Vault', () => {
  beforeEach(() => {
    clearStorage();
  });

  describe('saveLocalVaultProject', () => {
    it('saves a project successfully', () => {
      const result = saveLocalVaultProject(saveInput);
      assert.equal(result.ok, true);
      if (result.ok) {
        assert.equal(result.project.projectName, 'Test Project');
        assert.equal(result.project.clientName, 'Acme Corp');
        assert.equal(result.project.originalRequest, 'Build a login page');
        assert.equal(result.project.status, 'Requirements extracted');
      }
    });

    it('rejects empty project name', () => {
      const result = saveLocalVaultProject({ ...saveInput, projectName: '' });
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.error, 'Project name is required.');
      }
    });

    it('trims project name', () => {
      const result = saveLocalVaultProject({ ...saveInput, projectName: '  Test  ' });
      assert.equal(result.ok, true);
      if (result.ok) {
        assert.equal(result.project.projectName, 'Test');
      }
    });

    it('generates unique IDs for multiple saves', () => {
      const result1 = saveLocalVaultProject(saveInput);
      const result2 = saveLocalVaultProject({ ...saveInput, projectName: 'Second Project' });
      assert.equal(result1.ok, true);
      assert.equal(result2.ok, true);
      if (result1.ok && result2.ok) {
        assert.notEqual(result1.project.id, result2.project.id);
      }
    });
  });

  describe('loadLocalVaultProjects', () => {
    it('returns empty array when no projects exist', () => {
      const projects = loadLocalVaultProjects();
      assert.equal(projects.length, 0);
    });

    it('returns saved projects sorted by createdAt descending', () => {
      saveLocalVaultProject(saveInput);
      saveLocalVaultProject({ ...saveInput, projectName: 'Second Project' });
      const projects = loadLocalVaultProjects();
      assert.equal(projects.length, 2);
      assert.ok(projects[0].createdAt >= projects[1].createdAt);
    });

    it('maps project fields correctly', () => {
      saveLocalVaultProject(saveInput);
      const projects = loadLocalVaultProjects();
      assert.equal(projects.length, 1);
      assert.equal(projects[0].projectName, 'Test Project');
      assert.equal(projects[0].clientName, 'Acme Corp');
      assert.equal(projects[0].status, 'Requirements extracted');
    });
  });

  describe('getLocalVaultProject', () => {
    it('returns a saved project by ID', () => {
      const saveResult = saveLocalVaultProject(saveInput);
      assert.equal(saveResult.ok, true);
      if (!saveResult.ok) return;

      const result = getLocalVaultProject(saveResult.project.id);
      assert.equal(result.ok, true);
      if (result.ok) {
        assert.equal(result.project.id, saveResult.project.id);
        assert.equal(result.project.projectName, 'Test Project');
      }
    });

    it('returns error for non-existent project', () => {
      const result = getLocalVaultProject('BR-NONEXISTENT');
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.error, 'Project not found.');
      }
    });
  });

  describe('renameLocalVaultProject', () => {
    it('renames a project successfully', () => {
      const saveResult = saveLocalVaultProject(saveInput);
      assert.equal(saveResult.ok, true);
      if (!saveResult.ok) return;

      const result = renameLocalVaultProject(saveResult.project.id, { projectName: 'Renamed Project' });
      assert.equal(result.ok, true);
      if (result.ok) {
        assert.equal(result.project.projectName, 'Renamed Project');
      }
    });

    it('rejects empty project name on rename', () => {
      const saveResult = saveLocalVaultProject(saveInput);
      assert.equal(saveResult.ok, true);
      if (!saveResult.ok) return;

      const result = renameLocalVaultProject(saveResult.project.id, { projectName: '' });
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.error, 'Project name is required.');
      }
    });

    it('returns error for non-existent project on rename', () => {
      const result = renameLocalVaultProject('BR-NONEXISTENT', { projectName: 'Test' });
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.error, 'Project not found.');
      }
    });
  });

  describe('deleteLocalVaultProject', () => {
    it('deletes a project successfully', () => {
      const saveResult = saveLocalVaultProject(saveInput);
      assert.equal(saveResult.ok, true);
      if (!saveResult.ok) return;

      const result = deleteLocalVaultProject(saveResult.project.id);
      assert.equal(result.ok, true);

      const projects = loadLocalVaultProjects();
      assert.equal(projects.length, 0);
    });

    it('returns error for non-existent project on delete', () => {
      const result = deleteLocalVaultProject('BR-NONEXISTENT');
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.error, 'Project not found.');
      }
    });
  });

  describe('exportLocalVaultProject', () => {
    it('exports a project as JSON string', () => {
      const saveResult = saveLocalVaultProject(saveInput);
      assert.equal(saveResult.ok, true);
      if (!saveResult.ok) return;

      const result = exportLocalVaultProject(saveResult.project.id);
      assert.equal(result.ok, true);
      if (result.ok) {
        const parsed = JSON.parse(result.data);
        assert.equal(parsed.type, 'briefready-project');
        assert.equal(parsed.project.projectName, 'Test Project');
        assert.equal(parsed.project.clientName, 'Acme Corp');
      }
    });

    it('returns error for non-existent project on export', () => {
      const result = exportLocalVaultProject('BR-NONEXISTENT');
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.error, 'Project not found.');
      }
    });
  });

  describe('importLocalVaultProject', () => {
    it('imports a valid project export', () => {
      const exportData = {
        type: 'briefready-project',
        version: '1.0',
        exportedAt: new Date().toISOString(),
        project: {
          id: 'BR-IMPORTED',
          projectName: 'Imported Project',
          clientName: 'Import Co',
          originalRequest: 'Imported requirement',
          additionalContext: '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          status: 'Requirements extracted',
        },
      };

      const result = importLocalVaultProject(JSON.stringify(exportData));
      assert.equal(result.ok, true);
      if (result.ok) {
        assert.equal(result.project.projectName, 'Imported Project');
        assert.equal(result.project.clientName, 'Import Co');
        assert.ok(result.project.id.length > 0);
      }
    });

    it('rejects invalid JSON', () => {
      const result = importLocalVaultProject('not valid json');
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.error, 'Invalid JSON format.');
      }
    });

    it('rejects non-BriefReady exports', () => {
      const result = importLocalVaultProject(JSON.stringify({ type: 'other', data: {} }));
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.error, 'Not a valid BriefReady project export.');
      }
    });

    it('rejects missing project data', () => {
      const result = importLocalVaultProject(JSON.stringify({ type: 'briefready-project' }));
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.error, 'Missing project data in export.');
      }
    });

    it('validates project data against schema', () => {
      const result = importLocalVaultProject(
        JSON.stringify({
          type: 'briefready-project',
          version: '1.0',
          exportedAt: new Date().toISOString(),
          project: {
            id: 'BR-BAD',
            projectName: '',
            originalRequest: 'test',
            additionalContext: '',
            createdAt: 'not-a-date',
            status: 'invalid-status',
          },
        })
      );
      assert.equal(result.ok, false);
    });
  });
});
