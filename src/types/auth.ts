export type AuthUser = {
  id: string;
  email: string;
  createdAt: string | null;
};

export type AuthSession = {
  accessToken: string | null;
  user: AuthUser | null;
};

export type AuthState =
  | { status: 'loading' }
  | { status: 'authenticated'; user: AuthUser; session: AuthSession }
  | { status: 'unauthenticated' }
  | { status: 'error'; error: string };

export type VaultProject = {
  id: string;
  userId: string;
  projectName: string;
  clientName: string;
  originalRequest: string;
  additionalContext: string;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string | null;
  status: string;
  extraction: unknown | null;
  signOffRecord: unknown | null;
  approvedScenario: unknown | null;
};

export type VaultProjectListItem = {
  id: string;
  projectName: string;
  clientName: string;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string | null;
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
