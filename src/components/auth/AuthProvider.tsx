import { User, LogOut } from 'lucide-react';
import type { Session, AuthChangeEvent } from '@supabase/supabase-js';
import { createContext, useContext, useCallback, useEffect, useState } from 'react';
import type { AuthState, AuthUser, AuthSession } from '../../types/auth';
import {
  getSupabaseClient,
  isAuthConfigured,
  initialAuthState,
  isAuthLoadingState,
  isAuthenticatedState,
  getAuthUser,
  getAuthError,
  sessionToAuthSession,
  mapSupabaseErrorCode,
  formatAuthErrorMessage,
  type AuthErrorCode,
} from '../../lib/auth';
import { getSupabaseClient as getSupabaseClientLib } from '../../lib/auth';

interface AuthContextType {
  state: AuthState;
  signUp: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  isConfigured: boolean;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

interface AuthProviderProps {
  children: React.ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [state, setState] = useState<AuthState>(initialAuthState());
  const [mounted, setMounted] = useState(false);

  const supabase = getSupabaseClientLib();

  const initializeSession = useCallback(async () => {
    if (!supabase) {
      setState({ status: 'unauthenticated' });
      setMounted(true);
      return;
    }

    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        setState({ status: 'error', error: formatAuthErrorMessage(mapSupabaseErrorCode(error.message)) });
        setMounted(true);
        return;
      }

      if (data.session?.user) {
        setState({
          status: 'authenticated',
          user: {
            id: data.session.user.id,
            email: data.session.user.email ?? '',
            createdAt: data.session.user.created_at ?? null,
          },
          session: sessionToAuthSession(data.session),
        });
      } else {
        setState({ status: 'unauthenticated' });
      }
    } catch {
      setState({ status: 'unauthenticated' });
    } finally {
      setMounted(true);
    }
  }, [supabase]);

  useEffect(() => {
    initializeSession();

    const authListener = supabase?.auth.onAuthStateChange(
      async (_event: AuthChangeEvent, session: Session | null) => {
        if (!session) {
          setState({ status: 'unauthenticated' });
          return;
        }
        if (session.user) {
          setState({
            status: 'authenticated',
            user: {
              id: session.user.id,
              email: session.user.email ?? '',
              createdAt: session.user.created_at ?? null,
            },
            session: sessionToAuthSession(session),
          });
        }
      }
    );

    return () => {
      authListener?.data.subscription.unsubscribe();
    };
  }, [supabase, initializeSession]);

  const signUp = useCallback(
    async (email: string, password: string) => {
      if (!supabase) {
        return {
          ok: false,
          error: 'Authentication is not configured on this deployment.',
        };
      }

      try {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
        });

        if (error) {
          return {
            ok: false,
            error: formatAuthErrorMessage(mapSupabaseErrorCode(error.message)),
          };
        }

        if (data.user && !data.session) {
          return {
            ok: true,
            error: undefined,
          };
        }

        return { ok: true, error: undefined };
      } catch {
        return {
          ok: false,
          error: formatAuthErrorMessage('DATABASE_ERROR'),
        };
      }
    },
    [supabase]
  );

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!supabase) {
        return {
          ok: false,
          error: 'Authentication is not configured on this deployment.',
        };
      }

      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) {
          return {
            ok: false,
            error: formatAuthErrorMessage(mapSupabaseErrorCode(error.message)),
          };
        }

        if (data.session && data.user) {
          setState({
            status: 'authenticated',
            user: {
              id: data.user.id,
              email: data.user.email ?? '',
              createdAt: data.user.created_at ?? null,
            },
            session: sessionToAuthSession(data.session),
          });
        }

        return { ok: true, error: undefined };
      } catch {
        return {
          ok: false,
          error: formatAuthErrorMessage('DATABASE_ERROR'),
        };
      }
    },
    [supabase]
  );

  const signOut = useCallback(async () => {
    if (!supabase) {
      setState({ status: 'unauthenticated' });
      return;
    }

    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore signout errors; always clear local state
    }
    setState({ status: 'unauthenticated' });
  }, [supabase]);

  const resetPassword = useCallback(
    async (email: string) => {
      if (!supabase) {
        return {
          ok: false,
          error: 'Authentication is not configured on this deployment.',
        };
      }

      try {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth/reset-password`,
        });

        if (error) {
          return {
            ok: false,
            error: formatAuthErrorMessage(mapSupabaseErrorCode(error.message)),
          };
        }

        return { ok: true, error: undefined };
      } catch {
        return {
          ok: false,
          error: formatAuthErrorMessage('DATABASE_ERROR'),
        };
      }
    },
    [supabase]
  );

  const updatePassword = useCallback(
    async (newPassword: string) => {
      if (!supabase) {
        return {
          ok: false,
          error: 'Authentication is not configured on this deployment.',
        };
      }

      try {
        const { error } = await supabase.auth.updateUser({
          password: newPassword,
        });

        if (error) {
          return {
            ok: false,
            error: formatAuthErrorMessage(mapSupabaseErrorCode(error.message)),
          };
        }

        return { ok: true, error: undefined };
      } catch {
        return {
          ok: false,
          error: formatAuthErrorMessage('DATABASE_ERROR'),
        };
      }
    },
    [supabase]
  );

  const refreshSession = useCallback(async () => {
    if (!supabase) {
      setState({ status: 'unauthenticated' });
      return;
    }

    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        setState({ status: 'error', error: formatAuthErrorMessage(mapSupabaseErrorCode(error.message)) });
        return;
      }

      if (data.session?.user) {
        setState({
          status: 'authenticated',
          user: {
            id: data.session.user.id,
            email: data.session.user.email ?? '',
            createdAt: data.session.user.created_at ?? null,
          },
          session: sessionToAuthSession(data.session),
        });
      } else {
        setState({ status: 'unauthenticated' });
      }
    } catch {
      setState({ status: 'unauthenticated' });
    }
  }, [supabase]);

  const value: AuthContextType = {
    state,
    signUp,
    signIn,
    signOut,
    resetPassword,
    updatePassword,
    isConfigured: isAuthConfigured(),
    refreshSession,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export type { AuthState, AuthUser, AuthSession };

export function UserMenu({ onSignOut }: { onSignOut: () => void }) {
  const { state } = useAuth();

  if (state.status !== 'authenticated') {
    return null;
  }

  return (
    <div className="relative inline-block">
      <button
        type="button"
        className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-[#0E1729] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
      >
        <User className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">{state.user.email}</span>
        <span className="text-slate-400">▾</span>
      </button>
      <div className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-800 bg-[#0E1729] py-2 shadow-xl z-50">
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-200 hover:bg-slate-800/60 hover:text-teal-300"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );
}

export function useAuthUser(): AuthUser | null {
  const { state } = useAuth();
  return getAuthUser(state);
}

export function useIsAuthenticated(): boolean {
  const { state } = useAuth();
  return isAuthenticatedState(state);
}

export function useAuthError(): string | null {
  const { state } = useAuth();
  return getAuthError(state);
}

export function useIsAuthConfigured(): boolean {
  return isAuthConfigured();
}
