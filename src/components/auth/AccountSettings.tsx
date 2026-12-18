import { useState, useCallback } from 'react';
import { Lock, AlertCircle, ArrowRight, LogOut, Mail } from 'lucide-react';
import { useAuth } from './AuthProvider';

interface AccountSettingsProps {
  onSignOut: () => void;
  onClose?: () => void;
}

export function AccountSettings({ onSignOut, onClose }: AccountSettingsProps) {
  const { updatePassword, isConfigured } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setLocalError(null);
      setLocalSuccess(null);

      if (!newPassword || !confirmPassword) {
        setLocalError('Please enter and confirm your new password.');
        return;
      }

      if (newPassword !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }

      if (newPassword.length < 6) {
        setLocalError('Password must be at least 6 characters.');
        return;
      }

      setIsLoading(true);
      try {
        const result = await updatePassword(newPassword);
        if (result.ok) {
          setLocalSuccess('Password updated successfully.');
          setCurrentPassword('');
          setNewPassword('');
          setConfirmPassword('');
        } else {
          setLocalError(result.error ?? 'Password update failed.');
        }
      } finally {
        setIsLoading(false);
      }
    },
    [newPassword, confirmPassword, updatePassword]
  );

  if (!isConfigured) {
    return (
      <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-8 sm:p-12">
        <h2 className="font-display text-xl font-bold text-slate-50 sm:text-2xl">
          Account Settings
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          Account settings require a Supabase deployment.
        </p>
        <button
          type="button"
          onClick={onSignOut}
          className="mt-6 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-transparent px-4 py-2 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-600"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0E1729] p-6 sm:p-8 max-w-md mx-auto space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-50 sm:text-2xl">
          Account Settings
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Manage your account password and sign out.
        </p>
      </div>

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
            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            {localSuccess}
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="space-y-2">
          <label htmlFor="settings-current-password" className="block text-xs font-medium text-slate-400">
            Current password
          </label>
          <input
            id="settings-current-password"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
            className="w-full rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none transition-colors"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="settings-new-password" className="block text-xs font-medium text-slate-400">
            New password
          </label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" aria-hidden="true" />
            <input
              id="settings-new-password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              minLength={6}
              className="w-full rounded-lg border border-slate-700 bg-[#080E1A] pl-10 pr-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none transition-colors"
            />
          </div>
          <p className="text-[10px] text-slate-500">
            Must be at least 6 characters.
          </p>
        </div>

        <div className="space-y-2">
          <label htmlFor="settings-confirm-password" className="block text-xs font-medium text-slate-400">
            Confirm new password
          </label>
          <input
            id="settings-confirm-password"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            className="w-full rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none transition-colors"
          />
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full min-h-[44px] rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
        >
          {isLoading ? (
            <span className="flex items-center justify-center gap-2">
              <ArrowRight className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Updating...</span>
            </span>
          ) : (
            <span>Update password</span>
          )}
        </button>
      </form>

      <div className="pt-4 border-t border-slate-800/80">
        <button
          type="button"
          onClick={onSignOut}
          className="w-full min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-transparent px-4 py-2 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-600"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </section>
  );
}

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { state, isConfigured } = useAuth();

  if (!isConfigured) {
    return <>{children}</>;
  }

  if (state.status === 'loading') {
    return null;
  }

  if (state.status !== 'authenticated') {
    return null;
  }

  return <>{children}</>;
}

export function UnauthenticatedGuard({ children }: { children: React.ReactNode }) {
  const { state, isConfigured } = useAuth();

  if (!isConfigured) {
    return <>{children}</>;
  }

  if (state.status === 'loading') {
    return null;
  }

  if (state.status === 'authenticated') {
    return null;
  }

  return <>{children}</>;
}
