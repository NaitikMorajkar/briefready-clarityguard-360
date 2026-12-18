import { useState, useCallback } from 'react';
import { Mail, Lock, AlertCircle, ArrowRight, ArrowLeft } from 'lucide-react';
import { useAuth } from './AuthProvider';

interface SignUpPageProps {
  onSignUp: (email: string, password: string) => void;
  onSignIn?: () => void;
}

export function SignUpPage({ onSignUp, onSignIn }: SignUpPageProps) {
  const { signUp, isConfigured } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setLocalError(null);

      if (!email.trim() || !password || !confirmPassword) {
        setLocalError('Please fill in all fields.');
        return;
      }

      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }

      if (password.length < 6) {
        setLocalError('Password must be at least 6 characters.');
        return;
      }

      setIsLoading(true);
      try {
        const result = await signUp(email.trim(), password);
        if (result.ok) {
          onSignUp(email.trim(), password);
        } else {
          setLocalError(result.error ?? 'Sign up failed.');
        }
      } finally {
        setIsLoading(false);
      }
    },
    [email, password, confirmPassword, signUp, onSignUp]
  );

  if (!isConfigured) {
    return (
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-8 sm:p-12 text-center">
        <h2 className="font-display text-xl font-bold text-slate-50 sm:text-2xl">
          Authentication Not Configured
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          Sign-up requires a Supabase deployment. Configure VITE_SUPABASE_URL and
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
          Create your account
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Save projects to your Project Vault and access them from anywhere.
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
          <label htmlFor="signup-email" className="block text-xs font-medium text-slate-400">
            Email address
          </label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" aria-hidden="true" />
            <input
              id="signup-email"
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
          <label htmlFor="signup-password" className="block text-xs font-medium text-slate-400">
            Password
          </label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" aria-hidden="true" />
            <input
              id="signup-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              required
              minLength={6}
              className="w-full rounded-lg border border-slate-700 bg-[#080E1A] pl-10 pr-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none transition-colors"
            />
          </div>
          <p className="text-[10px] text-slate-500">
            Must be at least 6 characters.
          </p>
        </div>

        <div className="space-y-2">
          <label htmlFor="signup-confirm-password" className="block text-xs font-medium text-slate-400">
            Confirm password
          </label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" aria-hidden="true" />
            <input
              id="signup-confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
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
              <span>Creating account...</span>
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              <span>Create account</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </span>
          )}
        </button>
      </form>

      <div className="mt-6 pt-6 border-t border-slate-800/80">
        <p className="text-xs text-slate-400">
          Already have an account?{' '}
          {onSignIn ? (
            <button
              type="button"
              onClick={onSignIn}
              className="text-xs font-medium text-teal-400 hover:text-teal-300 underline"
            >
              Sign in
            </button>
          ) : (
            <span className="text-teal-400">Sign in</span>
          )}
        </p>
      </div>
    </section>
  );
}
