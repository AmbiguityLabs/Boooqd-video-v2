import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
} from 'lucide-react';
import type { AppRoute } from './ShellChrome';
import { useAuth } from '../lib/auth';
import { REIKAI_POSTER_CARDS } from '../lib/reikaiAssets';
import { useFocusTrap } from '../lib/useFocusTrap';

type AuthMode = 'signin' | 'signup' | 'magic';

const AUTH_RETURN_ROUTE_KEY = 'boooqd.auth.return_route.v1';

const AUTH_MODES: { id: AuthMode; label: string }[] = [
  { id: 'signin', label: 'Sign in' },
  { id: 'signup', label: 'Create' },
  { id: 'magic', label: 'Email link' },
];

function sanitizeAuthError(raw: string): string {
  const msg = raw.toLowerCase();
  if (msg.includes('invalid login credentials') || msg.includes('invalid credentials')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (msg.includes('user already registered') || msg.includes('already exists')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Please confirm your email address before signing in.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Too many attempts. Wait a moment and try again.';
  }
  if (msg.includes('password') && (msg.includes('short') || msg.includes('least') || msg.includes('weak'))) {
    return 'Use a password with at least 6 characters.';
  }
  if (msg.includes('invalid email') || msg.includes('unable to validate email')) {
    return 'Enter a valid email address.';
  }
  if (msg.includes('network') || msg.includes('failed to fetch')) {
    return 'Network error. Check your connection and try again.';
  }
  if (msg.includes('not configured')) {
    return 'Account sign-in is unavailable in this environment.';
  }
  return 'Sign-in could not be completed. Please try again.';
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function AuthSheet({
  open,
  note,
  returnRoute,
  onClose,
}: {
  open: boolean;
  note?: string | null;
  returnRoute?: AppRoute;
  onClose: () => void;
}) {
  const { configured, signInWithGoogle, signInWithPassword, signUpWithPassword, signInWithEmail } =
    useAuth();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open, onClose);

  if (!open) return null;

  const staticPlate = REIKAI_POSTER_CARDS[0];
  const anyBusy = busy || googleBusy;
  const formDisabled = anyBusy || !configured;

  const saveReturnRoute = () => {
    try {
      const target = returnRoute || 'home';
      window.sessionStorage.setItem(AUTH_RETURN_ROUTE_KEY, target);
    } catch {
      // ignore storage errors
    }
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured) return;
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      if (mode === 'magic') {
        saveReturnRoute();
        const res = await signInWithEmail(email.trim());
        if (res.error) setError(sanitizeAuthError(res.error));
        else if (res.sent) setMessage('Check your email for the one-time sign-in link.');
      } else if (mode === 'signup') {
        const res = await signUpWithPassword(email.trim(), password);
        if (res.error) setError(sanitizeAuthError(res.error));
        else if (res.needsConfirmation) setMessage('Confirmation email sent. Verify your inbox to continue.');
        else onClose();
      } else {
        const res = await signInWithPassword(email.trim(), password);
        if (res.error) setError(sanitizeAuthError(res.error));
        else onClose();
      }
    } catch {
      setError('Sign-in could not be completed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    if (!configured) return;
    setError(null);
    setMessage(null);
    setGoogleBusy(true);
    saveReturnRoute();
    try {
      const res = await signInWithGoogle();
      if (res.error) setError(sanitizeAuthError(res.error));
    } catch {
      setError('Google sign-in could not be started. Please try again.');
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to boooqd"
      className="fixed inset-0 z-50 h-[100dvh] w-full overflow-y-auto bg-[var(--bg)] text-[var(--ink)] outline-none lg:overflow-hidden"
    >
      <div className="flex min-h-[100dvh] w-full flex-col lg:grid lg:h-[100dvh] lg:grid-cols-[1.05fr_1fr]">
        {/* Desktop-only single static image (no carousel, hidden on mobile) */}
        <div className="relative hidden bg-[var(--surface)] lg:block lg:h-full lg:border-r lg:border-[var(--line)]">
          {!imageFailed && staticPlate && (
            <img
              src={staticPlate.image}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="h-full w-full object-cover"
            />
          )}
        </div>

        {/* Auth column */}
        <div className="flex flex-1 flex-col bg-[var(--bg)] px-5 py-6 sm:px-10 lg:overflow-y-auto lg:px-16">
          <div className="mb-6 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="studio-btn-secondary inline-flex h-11 items-center gap-2 px-4 text-[14px] cursor-pointer"
            >
              <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
              <span>Back</span>
            </button>
          </div>

          <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center gap-6 pb-[max(24px,env(safe-area-inset-bottom))]">
            {/* Heading + why sign-in is needed */}
            <header className="space-y-2">
              <h1 className="text-[28px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                {mode === 'signup'
                  ? 'Create your account'
                  : mode === 'magic'
                    ? 'Sign in with email link'
                    : 'Sign in'}
              </h1>
              <p className="text-[14px] leading-relaxed text-[var(--muted)]">
                {note || 'Sign in to generate media, save your library, and manage your wallet balance.'}
              </p>
            </header>

            {!configured && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-[var(--warn)]/30 bg-[var(--warn-bg)] px-4 py-3 text-[13px] text-[var(--warn)]"
              >
                <AlertCircle className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span>Sign-in is not configured in this environment, so the form is disabled.</span>
              </div>
            )}

            {/* 1. Continue with Google */}
            <button
              type="button"
              disabled={formDisabled}
              onClick={() => void handleGoogle()}
              className="studio-btn-secondary flex h-12 w-full items-center justify-center gap-3 px-5 text-[14px] font-medium cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              {googleBusy ? (
                <Loader2 className="h-[18px] w-[18px] animate-spin" strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <GoogleMark />
              )}
              <span>Continue with Google</span>
            </button>

            {/* 2. Divider */}
            <div className="flex items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1 bg-[var(--line)]" />
              <span className="text-[12px] text-[var(--text-muted)]">or</span>
              <span className="h-px flex-1 bg-[var(--line)]" />
            </div>

            {/* 3. Email form (Password sign-in, Signup, Email link) */}
            <div className="space-y-4">
              <div
                role="tablist"
                aria-label="Email sign-in mode"
                className="grid grid-cols-3 border-b border-[var(--line)]"
              >
                {AUTH_MODES.map((tab) => {
                  const isActive = mode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      disabled={!configured}
                      onClick={() => switchMode(tab.id)}
                      className={`h-11 border-b-2 text-[14px] transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                        isActive
                          ? 'border-[var(--accent)] font-medium text-[var(--ink)]'
                          : 'border-transparent text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="block text-[13px] font-medium text-[var(--ink-secondary)]">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[var(--muted)]"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <input
                      id="auth-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      disabled={formDisabled}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="studio-input h-12 w-full pl-11 pr-4 text-[15px] disabled:opacity-50"
                    />
                  </div>
                </div>

                {mode !== 'magic' && (
                  <div className="space-y-1.5">
                    <label htmlFor="auth-password" className="block text-[13px] font-medium text-[var(--ink-secondary)]">
                      Password
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[var(--muted)]"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <input
                        id="auth-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        required
                        minLength={6}
                        disabled={formDisabled}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                        className="studio-input h-12 w-full pl-11 pr-12 text-[15px] disabled:opacity-50"
                      />
                      <button
                        type="button"
                        disabled={!configured}
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-[8px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer disabled:opacity-50"
                      >
                        {showPassword ? (
                          <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
                        ) : (
                          <Eye className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-[13px] text-[var(--danger)]"
                  >
                    <AlertCircle className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={1.5} aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                {message && (
                  <div className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-[var(--ok)]/30 bg-[var(--ok-bg)] px-3.5 py-3 text-[13px] text-[var(--ok)]">
                    <CheckCircle2 className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={1.5} aria-hidden="true" />
                    <span>{message}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={formDisabled}
                  className="studio-btn-primary flex h-12 w-full items-center justify-center gap-2 px-6 text-[15px] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />}
                  <span>
                    {busy
                      ? 'Please wait…'
                      : mode === 'magic'
                        ? 'Send sign-in link'
                        : mode === 'signup'
                          ? 'Create account'
                          : 'Sign in'}
                  </span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
