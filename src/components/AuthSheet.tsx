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
import { AmbientBackdrop } from './AmbientBackdrop';
import type { AppRoute } from './ShellChrome';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../lib/auth';
import { SCREEN_ART } from '../lib/studioAssets';
import { useFocusTrap } from '../lib/useFocusTrap';

type AuthMode = 'signin' | 'signup' | 'magic';

const AUTH_RETURN_ROUTE_KEY = 'boooqd.auth.return_route.v1';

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
  const [artFailed, setArtFailed] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open, onClose);

  if (!open) return null;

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

  const heading =
    mode === 'signup'
      ? 'Create account'
      : mode === 'magic'
        ? 'Email me a link'
        : 'Welcome back';

  const submitLabel = busy
    ? 'Please wait…'
    : mode === 'magic'
      ? 'Send link'
      : mode === 'signup'
        ? 'Create account'
        : 'Sign in';

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Account sign-in"
      className="screen-enter fixed inset-0 z-50 h-[100dvh] w-full overflow-y-auto bg-[var(--bg)] text-[var(--ink)] outline-none"
    >
      <AmbientBackdrop
        src={SCREEN_ART.authThreshold.src}
        position={SCREEN_ART.authThreshold.position}
        variant="threshold"
        opacityClass="opacity-60"
      />
      <div className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[1020px] flex-col px-4 py-6 pb-[max(28px,env(safe-area-inset-bottom))] sm:px-6 lg:justify-center">
        <div className="mb-5 flex items-center">
          <button
            type="button"
            onClick={onClose}
            aria-label="Go back"
            className="studio-btn-secondary inline-flex h-11 items-center gap-2 bg-black/50 px-4 text-[14px] backdrop-blur-md cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
            <span>Back</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.08fr_1fr] lg:items-stretch">
          {/* Desktop cinematic doorway threshold */}
          <div className="cinema-frame-sheen relative hidden min-h-[580px] overflow-hidden rounded-none border border-white/15 bg-black/45 lg:flex lg:flex-col lg:justify-between">
            {!artFailed && (
              <img
                src={SCREEN_ART.authThreshold.src}
                alt={SCREEN_ART.authThreshold.alt}
                style={{ objectPosition: SCREEN_ART.authThreshold.position }}
                referrerPolicy="no-referrer"
                onError={() => setArtFailed(true)}
                className="video-frame-reveal absolute inset-0 h-full w-full object-cover"
              />
            )}
            <div className="cinema-vignette pointer-events-none absolute inset-0" aria-hidden="true" />

            <div className="relative z-10 flex items-center gap-2.5 p-7">
              <div className="flex items-center gap-2.5 rounded-[8px] border border-white/15 bg-black/45 px-3 py-1.5 backdrop-blur-md">
                <BrandLogo className="h-5 w-5" />
                <span className="text-[14px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                  boooqd
                </span>
              </div>
            </div>

            <div className="cinema-glass-caption relative z-10 space-y-1.5 px-7 py-6">
              <p className="text-[12px] font-medium text-[var(--ink-secondary)]">
                {SCREEN_ART.authThreshold.title}
              </p>
              <p className="text-[24px] font-semibold leading-[1.22] tracking-[-0.02em] text-[var(--ink)]">
                Turn quiet ideas into moving cinema.
              </p>
              <p className="text-[13px] text-[var(--ink-secondary)]">
                {SCREEN_ART.authThreshold.significance}
              </p>
            </div>
          </div>

          {/* Translucent matte-obsidian sign-in card */}
          <div className="cinema-glass-panel flex flex-col gap-5 rounded-[14px] p-5 sm:p-8">
            {/* Luminous rounded doorway banner on mobile/tablet */}
            {!artFailed && (
              <div className="cinema-frame-sheen relative aspect-[16/9] w-full overflow-hidden rounded-none border border-white/15 bg-black/45 lg:hidden">
                <img
                  src={SCREEN_ART.authThreshold.src}
                  alt={SCREEN_ART.authThreshold.alt}
                  style={{ objectPosition: '50% 42%' }}
                  referrerPolicy="no-referrer"
                  onError={() => setArtFailed(true)}
                  className="video-frame-reveal h-full w-full object-cover"
                />
                <div className="cinema-vignette pointer-events-none absolute inset-0" aria-hidden="true" />
                <div className="cinema-glass-caption absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <BrandLogo className="h-4 w-4" />
                    <span className="text-[13px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                      boooqd
                    </span>
                  </div>
                  <span className="truncate text-[12px] text-[var(--ink-secondary)]">
                    {SCREEN_ART.authThreshold.title}
                  </span>
                </div>
              </div>
            )}

            <header className="space-y-1.5">
              <h1 className="text-[24px] font-extrabold uppercase tracking-[-0.02em] text-[var(--ink)] sm:text-[26px]">
                {heading}
              </h1>
              <p className="text-[13.5px] leading-relaxed text-[var(--muted)]">
                {note || 'Sign in to generate media, save your library, and manage your balance.'}
              </p>
            </header>

            {!configured && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[10px] border border-[var(--warn)]/30 bg-[var(--warn-bg)] px-4 py-3 text-[13.5px] text-[var(--warn)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                <span>Sign-in is not configured in this environment.</span>
              </div>
            )}

            {/* 1. Continue with Google */}
            <button
              type="button"
              disabled={formDisabled}
              onClick={() => void handleGoogle()}
              className="studio-btn-secondary flex h-[52px] w-full items-center justify-center gap-3 px-5 text-[14px] font-medium cursor-pointer"
            >
              {googleBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.6} aria-hidden="true" />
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

            {/* 3. Direct form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-[12px] font-medium text-[var(--ink-secondary)]">
                  Email address
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                    strokeWidth={1.6}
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
                    className="studio-input h-[48px] w-full pl-11 pr-4 text-[14px]"
                  />
                </div>
              </div>

              {mode !== 'magic' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-password" className="block text-[12px] font-medium text-[var(--ink-secondary)]">
                    Password
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                      strokeWidth={1.6}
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
                      className="studio-input h-[48px] w-full pl-11 pr-12 text-[14px]"
                    />
                    <button
                      type="button"
                      disabled={!configured}
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer disabled:text-[var(--text-muted)] disabled:cursor-not-allowed"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-4 py-3 text-[13.5px] text-[var(--danger)]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {message && (
                <div className="flex items-start gap-2.5 rounded-[10px] border border-[var(--ok)]/30 bg-[var(--ok-bg)] px-4 py-3 text-[13.5px] text-[var(--ok)]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                  <span>{message}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={formDisabled}
                className="studio-btn-primary flex h-[52px] w-full items-center justify-center gap-2 px-6 text-[14px] cursor-pointer"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />}
                <span>{submitLabel}</span>
              </button>
            </form>

            {/* Text mode links */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[14px]">
              {mode !== 'signin' && (
                <button
                  type="button"
                  disabled={!configured}
                  onClick={() => switchMode('signin')}
                  className="min-h-[44px] text-[var(--ink-secondary)] hover:text-[var(--ink)] underline-offset-4 hover:underline cursor-pointer disabled:text-[var(--text-muted)]"
                >
                  Sign in with password
                </button>
              )}
              {mode !== 'signup' && (
                <button
                  type="button"
                  disabled={!configured}
                  onClick={() => switchMode('signup')}
                  className="min-h-[44px] text-[var(--ink-secondary)] hover:text-[var(--ink)] underline-offset-4 hover:underline cursor-pointer disabled:text-[var(--text-muted)]"
                >
                  Create account
                </button>
              )}
              {mode !== 'magic' && (
                <button
                  type="button"
                  disabled={!configured}
                  onClick={() => switchMode('magic')}
                  className="min-h-[44px] text-[var(--ink-secondary)] hover:text-[var(--ink)] underline-offset-4 hover:underline cursor-pointer disabled:text-[var(--text-muted)]"
                >
                  Email me a link
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
