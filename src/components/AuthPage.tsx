import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import {
  authFetch,
  setMemorySessionToken,
  signInWithGoogle,
} from '../lib/firebase';
import type { AuthUser } from '../types/grievance';

type AuthMode = 'login' | 'register' | 'forgot' | 'admin';

interface AuthPageProps {
  initialMode?: AuthMode;
  onAuthenticated: (user: AuthUser, notice: string) => void;
}

export function AuthPage({
  initialMode = 'login',
  onAuthenticated,
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');

  // Forgot password fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [previewCode, setPreviewCode] = useState<string | null>(null);

  // Admin fields
  const [adminNeedsBootstrap, setAdminNeedsBootstrap] = useState(false);
  const [adminStatusLoaded, setAdminStatusLoaded] = useState(false);
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminDesignation, setAdminDesignation] = useState('Chief Grievance Officer');
  const [adminPassword, setAdminPassword] = useState('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (mode !== 'admin' || adminStatusLoaded) return;
    fetch('/api/auth/admin-status')
      .then((res) => res.json())
      .then((data) => {
        setAdminNeedsBootstrap(Boolean(data.needsBootstrap));
        setAdminStatusLoaded(true);
      })
      .catch(() => {
        setAdminStatusLoaded(true);
      });
  }, [mode, adminStatusLoaded]);

  const clearFeedback = () => {
    setError(null);
    setInfo(null);
  };

  const handleGoogleSignIn = async () => {
    clearFeedback();
    setBusy(true);
    try {
      setMemorySessionToken(null);
      await signInWithGoogle();
      const res = await authFetch('/api/auth/me');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not complete Google sign-in.');
      }
      onAuthenticated(data.user, `Signed in as ${data.user.name}.`);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.';
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleCitizenLogin = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid credentials.');
        return;
      }
      setMemorySessionToken(data.token);
      onAuthenticated(data.user, `Welcome back, ${data.user.name}.`);
    } catch {
      setError('Unable to sign in right now. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (regPassword !== regConfirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: regName,
          email: regEmail,
          phone: regPhone,
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Registration failed.');
        return;
      }
      setMemorySessionToken(data.token);
      onAuthenticated(data.user, `Account created for ${data.user.name}.`);
    } catch {
      setError('Unable to complete registration. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestReset = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not process reset request.');
        return;
      }
      setPreviewCode(data.verificationCodePreview ?? null);
      setInfo(data.message);
      setResetStep('verify');
    } catch {
      setError('Unable to request reset code right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: resetEmail,
          code: resetCode,
          newPassword: resetNewPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not reset password.');
        return;
      }
      setInfo(data.message);
      setResetStep('request');
      setResetCode('');
      setResetNewPassword('');
      setPreviewCode(null);
      setLoginEmail(resetEmail);
      setMode('login');
    } catch {
      setError('Unable to reset password right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      const endpoint = adminNeedsBootstrap
        ? '/api/auth/admin-bootstrap'
        : '/api/auth/admin-login';
      const payload = adminNeedsBootstrap
        ? {
            name: adminName,
            email: adminEmail,
            phone: adminPhone,
            designation: adminDesignation,
            password: adminPassword,
          }
        : {
            email: adminEmail,
            password: adminPassword,
          };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Administrator authentication failed.');
        return;
      }
      setMemorySessionToken(data.token);
      setAdminNeedsBootstrap(false);
      onAuthenticated(
        data.user,
        adminNeedsBootstrap
          ? 'Administrator account configured and signed in.'
          : `Signed in to Admin Portal as ${data.user.name}.`,
      );
    } catch {
      setError('Unable to reach administrator sign-in service.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: AuthMode; label: string }> = [
    { id: 'login', label: 'Citizen Sign In' },
    { id: 'register', label: 'Create Account' },
    { id: 'forgot', label: 'Forgot Password' },
    { id: 'admin', label: 'Admin Access' },
  ];

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-12">
      <div className="mb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
          {mode === 'login' && 'Citizen Sign In'}
          {mode === 'register' && 'Create Citizen Account'}
          {mode === 'forgot' && 'Reset Your Password'}
          {mode === 'admin' && 'Administrator Portal Access'}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {mode === 'login' &&
            'Sign in to submit complaints, upload supporting documents, and review officer updates.'}
          {mode === 'register' &&
            'Register once with your name, email, and phone number to file and manage grievances online.'}
          {mode === 'forgot' &&
            'Generate a 6-digit verification code to choose a new password for your registered account.'}
          {mode === 'admin' &&
            'Authorized grievance officers can manage department queues, update case status, and review feedback.'}
        </p>
      </div>

      {/* Interactive Segmented Mode Selector */}
      <div
        role="tablist"
        aria-label="Account access mode"
        className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-200/70 rounded-lg mb-6"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mode === tab.id}
            onClick={() => {
              clearFeedback();
              setMode(tab.id);
            }}
            className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === tab.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
        {error && (
          <div
            role="alert"
            className="p-3.5 bg-red-50 border border-red-200 rounded-md text-sm text-red-800"
          >
            {error}
          </div>
        )}
        {info && (
          <div
            role="status"
            className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-md text-sm text-emerald-800"
          >
            {info}
          </div>
        )}

        {/* Google Sign-In Option for Citizen Login, Register, and Admin */}
        {(mode === 'login' || mode === 'register' || mode === 'admin') && (
          <div className="space-y-4">
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="w-full h-11 px-4 flex items-center justify-center gap-3 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>
                {mode === 'admin'
                  ? 'Continue with Google (Admin / Workspace Owner)'
                  : 'Continue with Google'}
              </span>
            </button>

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-slate-200" />
              <span className="px-3 text-xs text-slate-400">or use email and password</span>
              <div className="flex-grow border-t border-slate-200" />
            </div>
          </div>
        )}

        {/* Citizen Login Form */}
        {mode === 'login' && (
          <form onSubmit={handleCitizenLogin} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-slate-700"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    clearFeedback();
                    setMode('forgot');
                  }}
                  className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <input
                id="login-password"
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {busy ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {/* Citizen Registration Form */}
        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label
                htmlFor="reg-name"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                minLength={2}
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="e.g. Ananya Rao"
                className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="ananya@example.com"
                  className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                />
              </div>
              <div>
                <label
                  htmlFor="reg-phone"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Phone Number
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  required
                  minLength={7}
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="reg-password"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                />
              </div>
              <div>
                <label
                  htmlFor="reg-confirm"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Confirm Password
                </label>
                <input
                  id="reg-confirm"
                  type="password"
                  required
                  minLength={6}
                  value={regConfirm}
                  onChange={(e) => setRegConfirm(e.target.value)}
                  placeholder="Repeat password"
                  className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {busy ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>
        )}

        {/* Forgot Password Flow */}
        {mode === 'forgot' && (
          <div className="space-y-4">
            {resetStep === 'request' ? (
              <form onSubmit={handleRequestReset} className="space-y-4">
                <div>
                  <label
                    htmlFor="reset-email"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Registered Email Address
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span>{busy ? 'Generating Code...' : 'Send Reset Verification Code'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmReset} className="space-y-4">
                {previewCode && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700">
                    Verification code generated for testing:{' '}
                    <span className="font-mono font-semibold text-slate-900 text-sm">
                      {previewCode}
                    </span>
                  </div>
                )}
                <div>
                  <label
                    htmlFor="reset-code"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    6-Digit Verification Code
                  </label>
                  <input
                    id="reset-code"
                    type="text"
                    required
                    maxLength={6}
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="Enter 6-digit code"
                    className="w-full h-11 px-3.5 font-mono text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reset-new-pw"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    New Password
                  </label>
                  <input
                    id="reset-new-pw"
                    type="password"
                    required
                    minLength={6}
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                    placeholder="Choose a new password (min. 6 chars)"
                    className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setResetStep('request');
                      setPreviewCode(null);
                    }}
                    className="h-11 px-4 text-sm font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 h-11 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {busy ? 'Updating Password...' : 'Update Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Admin Access (First-Run Setup or Standard Login) */}
        {mode === 'admin' && (
          <form onSubmit={handleAdminSubmit} className="space-y-4">
            {adminNeedsBootstrap && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  <span>First-Run Administrator Setup</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  No password-based administrator has been claimed yet. Complete this one-time
                  setup to create the primary Admin credentials (or use Google Sign-In above).
                </p>
              </div>
            )}

            {adminNeedsBootstrap && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="admin-name"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Officer Full Name
                  </label>
                  <input
                    id="admin-name"
                    type="text"
                    required
                    minLength={2}
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="e.g. Rajesh Verma"
                    className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                  />
                </div>
                <div>
                  <label
                    htmlFor="admin-designation"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Designation
                  </label>
                  <input
                    id="admin-designation"
                    type="text"
                    required
                    value={adminDesignation}
                    onChange={(e) => setAdminDesignation(e.target.value)}
                    className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                  />
                </div>
              </div>
            )}

            <div className={adminNeedsBootstrap ? 'grid grid-cols-1 sm:grid-cols-2 gap-4' : ''}>
              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Administrator Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@smartgrievance.gov"
                  className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                />
              </div>

              {adminNeedsBootstrap && (
                <div>
                  <label
                    htmlFor="admin-phone"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Contact Phone
                  </label>
                  <input
                    id="admin-phone"
                    type="tel"
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    placeholder="+91 98000 00001"
                    className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                  />
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                {adminNeedsBootstrap ? 'Set Admin Password (min. 8 characters)' : 'Admin Password'}
              </label>
              <input
                id="admin-password"
                type="password"
                required
                minLength={adminNeedsBootstrap ? 8 : 1}
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder={
                  adminNeedsBootstrap ? 'Choose a strong password' : 'Enter administrator password'
                }
                className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 text-sm font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {busy
                ? 'Verifying...'
                : adminNeedsBootstrap
                  ? 'Claim Administrator Account'
                  : 'Sign In to Admin Portal'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
