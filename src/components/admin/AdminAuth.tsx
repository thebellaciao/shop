import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, KeyRound, Lock, ShieldCheck } from 'lucide-react';

export interface AdminSessionUser {
  id: number;
  username: string;
  email: string;
  role: 'owner' | 'staff';
}

interface AdminAuthProps {
  initialized: boolean;
  envPasscodeConfigured: boolean;
  logoUrl: string;
  onAuthenticated: (user: AdminSessionUser) => void;
  onBackToStore: () => void;
}

export const AdminAuth: React.FC<AdminAuthProps> = ({
  initialized,
  envPasscodeConfigured,
  logoUrl,
  onAuthenticated,
  onBackToStore,
}) => {
  const [mode, setMode] = useState<'login' | 'claim' | 'reset'>(
    initialized ? 'login' : 'claim',
  );
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const resp = await fetch('/api/auth/bootstrap', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BellaCiaoAdmin',
        },
        body: JSON.stringify({ username, email, password }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Setup failed.');
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete setup.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BellaCiaoAdmin',
        },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Sign in failed.');
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const resp = await fetch('/api/auth/reset-with-passcode', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BellaCiaoAdmin',
        },
        body: JSON.stringify({ passcode, newPassword }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Password reset failed.');
      setNotice(data.message || 'Password updated. You may now sign in.');
      setMode('login');
      setPasscode('');
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#141416] flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="p-6 bg-[#1E1E22] text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={logoUrl || '/uploads/bella-ciao-logo.png'}
              alt="Bella Ciao Pizza Point Logo"
              className="w-10 h-10 object-contain rounded-full bg-black"
            />
            <div>
              <h1 className="font-display font-extrabold text-2xl tracking-tight">
                Bella Ciao Management
              </h1>
              <p className="text-xs text-white/65">Private Restaurant Portal</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackToStore}
            aria-label="Return to customer website"
            className="text-xs text-white/75 hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Store</span>
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
              {notice}
            </div>
          )}

          {mode === 'claim' ? (
            <form onSubmit={handleClaim} className="space-y-4">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-700" />
                  <span>First-Time Owner Account Setup</span>
                </p>
                <p>
                  No administrator account exists yet. Create your private Owner (Super Admin) login below. Once claimed, this setup form locks permanently.
                </p>
              </div>

              <div>
                <label htmlFor="claim-user" className="block text-xs font-bold text-neutral-700 mb-1">
                  Owner Username
                </label>
                <input
                  id="claim-user"
                  required
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. owner"
                  className="w-full h-11 px-3.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#C8102E]"
                />
              </div>

              <div>
                <label htmlFor="claim-email" className="block text-xs font-bold text-neutral-700 mb-1">
                  Owner Email
                </label>
                <input
                  id="claim-email"
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@bellaciaopizza.pk"
                  className="w-full h-11 px-3.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#C8102E]"
                />
              </div>

              <div>
                <label htmlFor="claim-pass" className="block text-xs font-bold text-neutral-700 mb-1">
                  Strong Password (8+ characters)
                </label>
                <input
                  id="claim-pass"
                  required
                  minLength={8}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full h-11 px-3.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#C8102E]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl bg-[#C8102E] hover:bg-[#A60D25] text-white font-semibold text-sm cursor-pointer"
              >
                {loading ? 'Creating Owner Account...' : 'Create Owner Account & Enter'}
              </button>
            </form>
          ) : mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-id" className="block text-xs font-bold text-neutral-700 mb-1">
                  Username or Email
                </label>
                <input
                  id="login-id"
                  required
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter username or email"
                  className="w-full h-11 px-3.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#C8102E]"
                />
              </div>

              <div>
                <label htmlFor="login-pass" className="block text-xs font-bold text-neutral-700 mb-1">
                  Password
                </label>
                <input
                  id="login-pass"
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full h-11 px-3.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#C8102E]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl bg-[#C8102E] hover:bg-[#A60D25] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>{loading ? 'Signing in...' : 'Sign In to Dashboard'}</span>
              </button>

              <div className="pt-2 flex items-center justify-between text-xs text-neutral-500">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode('reset');
                  }}
                  className="hover:text-[#C8102E] font-medium cursor-pointer"
                >
                  Forgot password?
                </button>
                <span>Session expires after 12 hours</span>
              </div>
            </form>
          ) : (
            <form onSubmit={handleReset} className="space-y-4">
              <div className="p-3 rounded-xl bg-neutral-50 border border-black/10 text-xs text-neutral-700 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-[#C8102E]" />
                  <span>Reset Owner Password</span>
                </p>
                <p>
                  {envPasscodeConfigured
                    ? 'Enter your ADMIN_PASSCODE configured in Settings > Secrets and choose a new Owner password.'
                    : 'To reset the Owner password externally, set ADMIN_PASSCODE in Settings > Secrets. Staff members can ask the Owner to reset their account in Staff Settings.'}
                </p>
              </div>

              <div>
                <label htmlFor="reset-code" className="block text-xs font-bold text-neutral-700 mb-1">
                  ADMIN_PASSCODE Recovery Secret
                </label>
                <input
                  id="reset-code"
                  required
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#C8102E]"
                />
              </div>

              <div>
                <label htmlFor="reset-new-pass" className="block text-xs font-bold text-neutral-700 mb-1">
                  New Owner Password
                </label>
                <input
                  id="reset-new-pass"
                  required
                  minLength={8}
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#C8102E]"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="flex-1 h-11 rounded-xl border border-black/15 text-sm font-semibold cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 h-11 rounded-xl bg-[#C8102E] text-white text-sm font-semibold cursor-pointer"
                >
                  {loading ? 'Updating...' : 'Reset Password'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
