import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  X,
} from 'lucide-react';
import type { AppRoute } from './ShellChrome';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../lib/auth';
import { SCREEN_ART } from '../lib/studioAssets';
import { useFocusTrap } from '../lib/useFocusTrap';
import { CornerTicks } from './ui/CardPrimitives';

type AuthMode = 'signin' | 'signup' | 'magic';

const AUTH_RETURN_ROUTE_KEY = 'boooqd.auth.return_route.v1';

const SHOWCASE_SLIDES = [
  {
    src: SCREEN_ART.authThreshold.src,
    alt: SCREEN_ART.authThreshold.alt,
    position: SCREEN_ART.authThreshold.position,
    eyebrow: 'BOOOQD STUDIO',
    headline: 'Turn quiet ideas into moving cinema.',
  },
  {
    src: SCREEN_ART.videoStudio.src,
    alt: SCREEN_ART.videoStudio.alt,
    position: SCREEN_ART.videoStudio.position,
    eyebrow: 'VIDEO WORKBENCH',
    headline: 'Direct every shot with real cinema models.',
  },
  {
    src: SCREEN_ART.imageStudio.src,
    alt: SCREEN_ART.imageStudio.alt,
    position: SCREEN_ART.imageStudio.position,
    eyebrow: 'IMAGE CANVAS',
    headline: 'Shape still frames with crystal clarity.',
  },
  {
    src: SCREEN_ART.homeHeroVideo.src,
    alt: SCREEN_ART.homeHeroVideo.alt,
    position: SCREEN_ART.homeHeroVideo.position,
    eyebrow: 'TRANSPARENT PRICING',
    headline: 'Pay per generation in Bangladeshi Taka.',
  },
] as const;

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
  const [slideIdx, setSlideIdx] = useState(0);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const backdropMouseDownRef = useRef(false);
  useFocusTrap(dialogRef, open, onClose);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % SHOWCASE_SLIDES.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  const activeSlide = SHOWCASE_SLIDES[slideIdx];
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
        : 'Welcome to boooqd';

  const submitLabel = busy
    ? 'Please wait…'
    : mode === 'magic'
      ? 'Send link'
      : mode === 'signup'
        ? 'Create account'
        : 'Sign in';

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="bq-scrim fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto lg:p-6"
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) {
          onClose();
        }
        backdropMouseDownRef.current = false;
      }}
    >
      {/* Centered opaque split modal on desktop, full-screen sheet on mobile */}
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Account sign-in"
        className="screen-enter slab-opaque-metal relative flex min-h-[100dvh] w-full flex-col overflow-y-auto bg-[#111114] text-[var(--ink)] outline-none lg:my-auto lg:grid lg:h-auto lg:max-h-[min(90dvh,680px)] lg:min-h-[560px] lg:max-w-[920px] lg:grid-cols-[1.06fr_1fr] lg:overflow-hidden lg:rounded-[18px] lg:border lg:border-dotted lg:border-white/18"
      >
        {/* Left visual showcase (unified 16px frame + corner ticks) */}
        <div className="relative hidden overflow-hidden rounded-[16px] border border-dotted border-white/14 bg-[#0B0B0D] lg:m-3 lg:flex lg:flex-col lg:justify-end">
          <CornerTicks accent />
          <img
            key={activeSlide.src}
            src={activeSlide.src}
            alt={activeSlide.alt}
            style={{ objectPosition: activeSlide.position }}
            referrerPolicy="no-referrer"
            className="video-frame-reveal absolute inset-0 h-full w-full rounded-[16px] object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.22)_0%,rgba(0,0,0,0.1)_40%,rgba(0,0,0,0.86)_100%)]"
          />

          <div className="relative z-10 space-y-5 p-8">
            <div className="space-y-1.5">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                {activeSlide.eyebrow}
              </p>
              <p className="max-w-[320px] text-[24px] font-bold leading-[1.18] tracking-[-0.025em] text-white">
                {activeSlide.headline}
              </p>
            </div>

            {/* Bottom segmented progress selector bar (Higgsfield 05) */}
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Showcase slides">
              {SHOWCASE_SLIDES.map((slide, idx) => {
                const active = idx === slideIdx;
                return (
                  <button
                    key={slide.eyebrow}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Show slide ${idx + 1}: ${slide.eyebrow}`}
                    onClick={() => setSlideIdx(idx)}
                    className={`h-[3px] flex-1 cursor-pointer transition-colors ${
                      active ? 'bg-[var(--accent)]' : 'bg-white/28 hover:bg-white/55'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Right auth column */}
        <div className="relative flex flex-1 flex-col justify-between overflow-y-auto px-5 pb-[max(28px,env(safe-area-inset-bottom))] pt-5 sm:px-8 lg:px-10 lg:py-8">
          {/* Top close button */}
          <div className="sticky top-0 z-20 -mx-5 flex items-center justify-end border-b border-dotted border-white/10 bg-[#111114] px-5 py-2 sm:-mx-8 sm:px-8 lg:static lg:mx-0 lg:border-b-0 lg:bg-transparent lg:px-0 lg:py-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sign-in"
              className="bq-icon-btn h-10 w-10 rounded-[10px] bg-white/[0.06] text-[var(--muted)] transition-colors hover:bg-white/[0.12] hover:text-[var(--ink)] cursor-pointer lg:h-9 lg:w-9"
            >
              <X className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>

          <div className="mx-auto flex w-full max-w-[340px] flex-col gap-5 py-4 lg:py-2">
            {/* Compact 14px banner on mobile matching card radius */}
            <div className="relative aspect-[16/8] w-full overflow-hidden rounded-[14px] border border-dotted border-white/14 bg-[#0B0B0D] lg:hidden">
              <CornerTicks accent />
              <img
                src={activeSlide.src}
                alt={activeSlide.alt}
                style={{ objectPosition: activeSlide.position }}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.08)_0%,rgba(0,0,0,0.78)_100%)]"
              />
              <p className="absolute bottom-2.5 left-3 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">
                {activeSlide.eyebrow}
              </p>
            </div>

            {/* Centered logo + heading (Higgsfield 05) */}
            <header className="flex flex-col items-center gap-2.5 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-white/[0.08]">
                <BrandLogo className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h1 className="text-[22px] font-bold tracking-[-0.025em] text-[var(--ink)]">
                  {heading}
                </h1>
                <p className="text-[13px] leading-relaxed text-[var(--muted)]">
                  {note || 'Generate videos & images, keep your library, manage your balance.'}
                </p>
              </div>
            </header>

            {!configured && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[10px] border border-dotted border-[var(--warn)]/40 bg-[var(--warn-bg)] px-3.5 py-2.5 text-[13px] text-[var(--warn)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                <span>Sign-in is not configured in this environment.</span>
              </div>
            )}

            {/* Strictly real wired Google OAuth */}
            <button
              type="button"
              disabled={formDisabled}
              onClick={() => void handleGoogle()}
              className="flex h-[46px] w-full items-center justify-center gap-2.5 rounded-[10px] border-0 bg-white/[0.09] px-4 text-[13.5px] font-semibold text-[var(--ink)] transition-colors hover:bg-white/[0.14] cursor-pointer disabled:bg-white/[0.04] disabled:text-[var(--muted)] disabled:cursor-not-allowed"
            >
              {googleBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.7} aria-hidden="true" />
              ) : (
                <GoogleMark />
              )}
              <span>Continue with Google</span>
            </button>

            <div className="flex items-center gap-3" aria-hidden="true">
              <span className="flex-1 border-t border-dotted border-white/16" />
              <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
                or
              </span>
              <span className="flex-1 border-t border-dotted border-white/16" />
            </div>

            {/* Strictly real wired Email / Password / Magic Link form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-[12px] font-medium text-[var(--ink-secondary)]">
                  Email address
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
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
                    className="studio-input h-[44px] w-full pl-10 pr-4 text-[13.5px]"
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
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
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
                      className="studio-input h-[44px] w-full pl-10 pr-11 text-[13.5px]"
                    />
                    <button
                      type="button"
                      disabled={!configured}
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="bq-icon-btn absolute right-0.5 top-1/2 h-10 w-10 -translate-y-1/2 rounded-[7px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer disabled:text-[var(--text-muted)] disabled:cursor-not-allowed lg:right-1 lg:h-9 lg:w-9"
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
                  className="flex items-start gap-2 rounded-[10px] border border-dotted border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3.5 py-2.5 text-[12.5px] text-[var(--danger)]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {message && (
                <div className="flex items-start gap-2 rounded-[10px] border border-dotted border-[var(--ok)]/40 bg-[var(--ok-bg)] px-3.5 py-2.5 text-[12.5px] text-[var(--ok)]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                  <span>{message}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={formDisabled}
                className="studio-btn-primary flex h-[46px] w-full items-center justify-center gap-2 px-5 text-[13.5px] font-bold uppercase tracking-[0.02em] cursor-pointer"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />}
                <span>{submitLabel}</span>
              </button>
            </form>
          </div>

          {/* Mode switch links */}
          <div className="mx-auto flex w-full max-w-[340px] flex-wrap items-center justify-center gap-x-5 gap-y-1 pt-2 text-[12.5px]">
            {mode !== 'signin' && (
              <button
                type="button"
                disabled={!configured}
                onClick={() => switchMode('signin')}
                className="min-h-[36px] text-[var(--ink-secondary)] hover:text-[var(--ink)] underline-offset-4 hover:underline cursor-pointer disabled:text-[var(--text-muted)]"
              >
                Sign in with password
              </button>
            )}
            {mode !== 'signup' && (
              <button
                type="button"
                disabled={!configured}
                onClick={() => switchMode('signup')}
                className="min-h-[36px] text-[var(--ink-secondary)] hover:text-[var(--ink)] underline-offset-4 hover:underline cursor-pointer disabled:text-[var(--text-muted)]"
              >
                Create account
              </button>
            )}
            {mode !== 'magic' && (
              <button
                type="button"
                disabled={!configured}
                onClick={() => switchMode('magic')}
                className="min-h-[36px] text-[var(--ink-secondary)] hover:text-[var(--ink)] underline-offset-4 hover:underline cursor-pointer disabled:text-[var(--text-muted)]"
              >
                Email me a link
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
