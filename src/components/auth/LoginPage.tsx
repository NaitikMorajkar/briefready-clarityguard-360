import { useState, useCallback } from 'react';
import { Mail, Lock, AlertCircle, ArrowRight } from 'lucide-react';
import { useAuth } from './AuthProvider';

interface LoginPageProps {
  onSignIn: (email: string, password: string) => void;
  onSignUp?: () => void;
  onForgotPassword?: () => void;
}

export function LoginPage({
  onSignIn,
  onSignUp,
  onForgotPassword,
}: LoginPageProps) {
  const { signIn, isConfigured } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setLocalError(null);

      if (!email.trim() || !password) {
        setLocalError('Please enter both email and password.');
        return;
      }

      setIsLoading(true);
      try {
        const result = await signIn(email.trim(), password);
        if (result.ok) {
          onSignIn(email.trim(), password);
        } else {
          setLocalError(result.error ?? 'Sign in failed.');
        }
      } finally {
        setIsLoading(false);
      }
    },
    [email, password, signIn, onSignIn]
  );

  const handleForgotPassword = useCallback(() => {
    if (onForgotPassword) {
      onForgotPassword();
    }
  }, [onForgotPassword]);

  if (!isConfigured) {
    return (
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-8 sm:p-12 text-center">
        <h2 className="font-display text-xl font-bold text-slate-50 sm:text-2xl">
          Authentication Not Configured
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          Sign-in requires a Supabase deployment. Configure VITE_SUPABASE_URL and
          VITE_SUPABASE_ANON_KEY to enable accounts.
        </p>
        <p className="mt-4 text-xs text-slate-500">
          You can continue using BriefReady in guest mode without an account.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6 sm:p-8 max-w-md mx-auto">
      <div className="text-center mb-8">
        <h2 className="font-display text-xl font-bold text-slate-50 sm:text-2xl">
          Sign in to BriefReady
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Access your saved projects and Project Vault.
        </p>
      </div>

      {localError && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3">
          <p className="text-xs text-red-200 flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {localError}
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="space-y-2">
          <label htmlFor="login-email" className="block text-xs font-medium text-slate-400">
            Email address
          </label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" aria-hidden="true" />
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              className="w-full rounded-lg border border-slate-700 bg-[#080E1A] pl-10 pr-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none transition-colors"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="login-password" className="block text-xs font-medium text-slate-400">
            Password
          </label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" aria-hidden="true" />
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              className="w-full rounded-lg border border-slate-700 bg-[#080E1A] pl-10 pr-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none transition-colors"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full min-h-[44px] rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
        >
          {isLoading ? (
            <span className="flex items-center justify-center gap-2">
              <ArrowRight className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Signing in...</span>
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              <span>Sign in</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </span>
          )}
        </button>
      </form>

      <div className="mt-6 pt-6 border-t border-slate-800/80 space-y-3">
        <p className="text-xs text-slate-400">
          Don't have an account?{' '}
          {onSignUp ? (
            <button
              type="button"
              onClick={onSignUp}
              className="text-xs font-medium text-teal-400 hover:text-teal-300 underline"
            >
              Sign up
            </button>
          ) : (
            <span className="text-teal-400">Sign up</span>
          )}
        </p>

        <p className="text-xs text-slate-400">
          Forgot your password?{' '}
          {onForgotPassword ? (
            <button
              type="button"
              onClick={handleForgotPassword}
              className="text-xs font-medium text-teal-400 hover:text-teal-300 underline"
            >
              Reset password
            </button>
          ) : (
            <span className="text-teal-400">Reset password</span>
          )}
        </p>

        <p className="mt-4 text-xs text-slate-500 italic">
          Guest mode: You can continue using BriefReady without signing in.
        </p>
      </div>
    </section>
  );
}
