import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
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
import { Skeleton } from './States';
import { CornerTicks } from './ui/CardPrimitives';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { SCREEN_ART } from '../lib/studioAssets';
import { useFocusTrap } from '../lib/useFocusTrap';

type AuthMode = 'signin' | 'signup' | 'magic' | 'reset' | 'update_password';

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

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeAuthError(raw: string): string {
  const msg = raw.toLowerCase();
  if (msg.includes('invalid login credentials') || msg.includes('invalid credentials')) {
    return 'Incorrect email or password. Please check your details and try again.';
  }
  if (msg.includes('user already registered') || msg.includes('already exists')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Please confirm your email address from your inbox before signing in.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests') || msg.includes('security purposes')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (msg.includes('same password') || msg.includes('different from the old')) {
    return 'Choose a new password that is different from your previous one.';
  }
  if (msg.includes('password') && (msg.includes('short') || msg.includes('least') || msg.includes('weak'))) {
    return 'Use a password with at least 6 characters.';
  }
  if (msg.includes('invalid email') || msg.includes('unable to validate email')) {
    return 'Enter a valid email address.';
  }
  if (msg.includes('signup') && msg.includes('disabled')) {
    return 'New account sign-ups are currently paused. Please try again later.';
  }
  if (msg.includes('expired') || msg.includes('invalid token')) {
    return 'That link has expired. Please request a fresh one.';
  }
  if (msg.includes('network') || msg.includes('failed to fetch')) {
    return 'Network connection error. Check your internet and try again.';
  }
  if (msg.includes('not configured')) {
    return 'Account sign-in is unavailable in this environment.';
  }
  return 'Request could not be completed. Please try again.';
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
  recoveryMode = false,
  onClose,
}: {
  open: boolean;
  note?: string | null;
  returnRoute?: AppRoute;
  recoveryMode?: boolean;
  onClose: () => void;
}) {
  const {
    configured,
    loading: authChecking,
    signInWithGoogle,
    signInWithPassword,
    signUpWithPassword,
    signInWithEmail,
    resetPasswordForEmail,
    updatePassword,
  } = useAuth();
  const { t } = useI18n();

  const [mode, setMode] = useState<AuthMode>(recoveryMode ? 'update_password' : 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const [desktopImgLoaded, setDesktopImgLoaded] = useState(false);
  const [mobileImgLoaded, setMobileImgLoaded] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const backdropMouseDownRef = useRef(false);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  useFocusTrap(dialogRef, open, onClose);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % SHOWCASE_SLIDES.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (open && recoveryMode) {
      setMode('update_password');
      setPassword('');
      setConfirmPassword('');
      setError(null);
      setEmailError(null);
      setPasswordError(null);
      setConfirmError(null);
      setMessage(null);
    } else if (open && !recoveryMode && mode === 'update_password') {
      setMode('signin');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, recoveryMode]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setEmailError(null);
    setPasswordError(null);
    setConfirmError(null);
    setMessage(null);
  }, [open]);

  useEffect(() => {
    setDesktopImgLoaded(false);
    setMobileImgLoaded(false);
  }, [slideIdx]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  if (!open) return null;

  const activeSlide = SHOWCASE_SLIDES[slideIdx];
  const anyBusy = busy || googleBusy;
  const formDisabled = anyBusy || !configured || authChecking;
  const isUpdatePasswordMode = mode === 'update_password';
  const isRecoveryMode = mode === 'reset' || mode === 'magic' || isUpdatePasswordMode;

  const saveReturnRoute = () => {
    try {
      const target = returnRoute || 'home';
      window.sessionStorage.setItem(AUTH_RETURN_ROUTE_KEY, target);
    } catch {
      // ignore storage errors
    }
  };

  const clearFeedback = () => {
    setError(null);
    setEmailError(null);
    setPasswordError(null);
    setConfirmError(null);
    setMessage(null);
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    clearFeedback();
    if (next === 'reset' || next === 'magic') {
      window.requestAnimationFrame(() => emailInputRef.current?.focus());
    }
  };

  const validateFields = (): boolean => {
    let valid = true;
    setEmailError(null);
    setPasswordError(null);
    setConfirmError(null);

    if (isUpdatePasswordMode) {
      if (!password || password.length < 6) {
        setPasswordError('Use a password with at least 6 characters.');
        valid = false;
      }
      if (confirmPassword !== password) {
        setConfirmError('Passwords do not match.');
        valid = false;
      }
      return valid;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      setEmailError('Enter a valid email address.');
      valid = false;
    }

    if (mode !== 'magic' && mode !== 'reset') {
      if (!password) {
        setPasswordError('Enter your password.');
        valid = false;
      } else if (mode === 'signup' && password.length < 6) {
        setPasswordError('Use a password with at least 6 characters.');
        valid = false;
      }
    }

    return valid;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured || anyBusy) return;
    setError(null);
    setMessage(null);

    if (!validateFields()) return;

    const cleanEmail = email.trim();
    setBusy(true);
    try {
      if (isUpdatePasswordMode) {
        const res = await updatePassword(password);
        if (res.error) {
          setError(sanitizeAuthError(res.error));
        } else {
          setPassword('');
          setConfirmPassword('');
          setMessage('Password updated successfully. You are signed in.');
          if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
          closeTimerRef.current = window.setTimeout(() => {
            onClose();
          }, 1200);
        }
      } else if (mode === 'reset') {
        saveReturnRoute();
        const res = await resetPasswordForEmail(cleanEmail);
        if (res.error) {
          setError(sanitizeAuthError(res.error));
        } else if (res.sent) {
          setMessage(
            'If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.',
          );
        }
      } else if (mode === 'magic') {
        saveReturnRoute();
        const res = await signInWithEmail(cleanEmail);
        if (res.error) setError(sanitizeAuthError(res.error));
        else if (res.sent) setMessage('Check your inbox for the one-time sign-in link.');
      } else if (mode === 'signup') {
        const res = await signUpWithPassword(cleanEmail, password);
        if (res.error) setError(sanitizeAuthError(res.error));
        else if (res.needsConfirmation) {
          setMessage('Confirmation email sent. Verify your inbox to activate your account.');
        } else {
          onClose();
        }
      } else {
        const res = await signInWithPassword(cleanEmail, password);
        if (res.error) setError(sanitizeAuthError(res.error));
        else onClose();
      }
    } catch {
      setError('Request could not be completed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    if (!configured || anyBusy) return;
    clearFeedback();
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

  const heading = isUpdatePasswordMode
    ? t('auth.setNewPassword')
    : mode === 'reset'
      ? t('auth.resetPassword')
      : mode === 'signup'
        ? t('auth.createAccount')
        : mode === 'magic'
          ? t('auth.emailLink')
          : t('auth.welcome');

  const subtitle = isUpdatePasswordMode
    ? 'Choose a strong new password (at least 6 characters) to secure your account.'
    : mode === 'reset'
      ? 'Enter your account email and we will send you a secure reset link.'
      : mode === 'magic'
        ? 'We will send a one-time link to sign in without a password.'
        : mode === 'signup'
          ? 'Start generating videos and images in Bangladeshi Taka.'
          : note || 'Generate videos & images, keep your library, manage your balance.';

  const submitLabel = busy
    ? isUpdatePasswordMode
      ? t('auth.savingPassword')
      : mode === 'reset'
        ? 'Sending reset link…'
        : mode === 'magic'
          ? 'Sending link…'
          : mode === 'signup'
            ? 'Creating account…'
            : 'Signing in…'
    : isUpdatePasswordMode
      ? t('auth.saveNewPassword')
      : mode === 'reset'
        ? 'Send reset link'
        : mode === 'magic'
          ? 'Send sign-in link'
          : mode === 'signup'
            ? t('auth.createAccount')
            : t('auth.signIn');

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="bq-scrim fixed inset-0 z-[90] flex items-end justify-center overflow-y-auto md:items-center md:p-6"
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
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={heading}
        className="sheet-slide-up md:screen-enter slab-opaque-metal relative flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[18px] border-t border-dotted border-white/18 bg-[#111114] text-[var(--ink)] outline-none md:my-auto md:max-h-[min(90dvh,700px)] md:max-w-[460px] md:rounded-[18px] md:border lg:grid lg:min-h-[580px] lg:max-w-[920px] lg:grid-cols-[1.05fr_1fr]"
      >
        <CornerTicks className="hidden lg:block" accent />

        <div className="flex shrink-0 justify-center pb-1 pt-2.5 md:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-white/22" />
        </div>

        {/* Left visual showcase on desktop */}
        <div className="relative hidden overflow-hidden rounded-[16px] border border-dotted border-white/14 bg-[#0B0B0D] lg:m-3 lg:flex lg:flex-col lg:justify-end">
          <CornerTicks accent />
          {!desktopImgLoaded && (
            <Skeleton className="absolute inset-0 h-full w-full rounded-[16px]" />
          )}
          <img
            key={activeSlide.src}
            src={activeSlide.src}
            alt={activeSlide.alt}
            onLoad={() => setDesktopImgLoaded(true)}
            style={{ objectPosition: activeSlide.position }}
            referrerPolicy="no-referrer"
            className={`absolute inset-0 h-full w-full rounded-[16px] object-cover transition-opacity duration-300 ${
              desktopImgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.18)_0%,rgba(0,0,0,0.08)_40%,rgba(0,0,0,0.86)_100%)]"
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
                    className={`h-[3px] flex-1 cursor-pointer rounded-full transition-colors ${
                      active ? 'bg-[var(--accent)]' : 'bg-white/28 hover:bg-white/55'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Right auth column */}
        <div className="relative flex min-h-0 flex-1 flex-col justify-between overflow-y-auto px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-2 sm:px-8 md:pt-5 lg:px-10 lg:py-8">
          <div className="sticky top-0 z-20 -mx-5 flex items-center justify-between border-b border-dotted border-white/10 bg-[#111114] px-5 py-2 sm:-mx-8 sm:px-8 md:static md:mx-0 md:border-b-0 md:bg-transparent md:px-0 md:py-0">
            {isRecoveryMode && !isUpdatePasswordMode ? (
              <button
                type="button"
                disabled={anyBusy}
                onClick={() => switchMode('signin')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] px-2 text-[12.5px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ink)] cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                <span>{t('auth.back')}</span>
              </button>
            ) : (
              <span className="h-1 w-1" aria-hidden="true" />
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close sign-in"
              className="bq-icon-btn h-10 w-10 rounded-[10px] bg-white/[0.06] text-[var(--muted)] transition-colors hover:bg-white/[0.12] hover:text-[var(--ink)] cursor-pointer lg:h-9 lg:w-9"
            >
              <X className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>

          <div className="mx-auto flex w-full max-w-[356px] flex-col gap-4 py-3 lg:py-2">
            {!isRecoveryMode && (
              <div className="relative aspect-[21/8] w-full overflow-hidden rounded-[16px] border border-dotted border-white/14 bg-[#0B0B0D] lg:hidden">
                <CornerTicks accent />
                {!mobileImgLoaded && (
                  <Skeleton className="absolute inset-0 h-full w-full rounded-[16px]" />
                )}
                <img
                  src={activeSlide.src}
                  alt={activeSlide.alt}
                  onLoad={() => setMobileImgLoaded(true)}
                  style={{ objectPosition: activeSlide.position }}
                  referrerPolicy="no-referrer"
                  className={`h-full w-full object-cover transition-opacity duration-300 ${
                    mobileImgLoaded ? 'opacity-100' : 'opacity-0'
                  }`}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.08)_0%,rgba(0,0,0,0.80)_100%)]"
                />
                <p className="absolute bottom-2.5 left-3 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">
                  {activeSlide.eyebrow}
                </p>
              </div>
            )}

            <header className="flex flex-col items-center gap-2 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-dotted border-white/14 bg-white/[0.06]">
                <BrandLogo className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h1 className="text-[22px] font-bold tracking-[-0.025em] text-[var(--ink)]">
                  {heading}
                </h1>
                <p className="text-[13px] leading-relaxed text-[var(--muted)]">{subtitle}</p>
              </div>
            </header>

            {!isRecoveryMode && (
              <div
                className="studio-segmented w-full"
                role="tablist"
                aria-label="Authentication mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  data-active={mode === 'signin'}
                  disabled={anyBusy}
                  onClick={() => switchMode('signin')}
                  className="studio-seg-btn flex-1 cursor-pointer"
                >
                  {t('auth.signIn')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  data-active={mode === 'signup'}
                  disabled={anyBusy}
                  onClick={() => switchMode('signup')}
                  className="studio-seg-btn flex-1 cursor-pointer"
                >
                  {t('auth.createAccount')}
                </button>
              </div>
            )}

            {!configured && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[12px] border border-dotted border-[var(--warn)]/40 bg-[var(--warn-bg)] px-3.5 py-2.5 text-[12.5px] text-[var(--warn)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                <span>Sign-in is not configured in this environment.</span>
              </div>
            )}

            {authChecking ? (
              <div className="space-y-3" aria-busy="true" aria-label="Checking sign-in status">
                <Skeleton className="h-[46px] w-full rounded-[12px]" />
                <Skeleton className="h-[44px] w-full rounded-[12px]" />
                <Skeleton className="h-[44px] w-full rounded-[12px]" />
                <Skeleton className="h-[46px] w-full rounded-[12px]" />
              </div>
            ) : (
              <>
                {!isRecoveryMode && (
                  <>
                    <button
                      type="button"
                      disabled={formDisabled}
                      aria-busy={googleBusy}
                      onClick={() => void handleGoogle()}
                      className={`flex h-[46px] w-full items-center justify-center gap-2.5 rounded-[12px] border border-dotted border-white/14 bg-white/[0.08] px-4 text-[13.5px] font-semibold text-[var(--ink)] transition-colors hover:border-white/28 hover:bg-white/[0.13] cursor-pointer disabled:cursor-not-allowed disabled:opacity-75 ${
                        googleBusy ? 'bq-btn-shimmer border-[var(--accent-border)] bg-white/[0.10]' : ''
                      }`}
                    >
                      {googleBusy ? (
                        <Loader2
                          className="h-4 w-4 animate-spin text-[var(--accent)]"
                          strokeWidth={1.9}
                          aria-hidden="true"
                        />
                      ) : (
                        <GoogleMark />
                      )}
                      <span>{googleBusy ? t('auth.googleConnecting') : t('auth.google')}</span>
                    </button>

                    <div className="flex items-center gap-3" aria-hidden="true">
                      <span className="flex-1 border-t border-dotted border-white/14" />
                      <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
                        or
                      </span>
                      <span className="flex-1 border-t border-dotted border-white/14" />
                    </div>
                  </>
                )}

                <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
                  {!isUpdatePasswordMode && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="auth-email"
                        className="block text-[12px] font-medium text-[var(--ink-secondary)]"
                      >
                        {t('auth.emailLabel')}
                      </label>
                      <div className="relative">
                        <Mail
                          className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${
                            emailError ? 'text-[var(--danger)]' : 'text-[var(--muted)]'
                          }`}
                          strokeWidth={1.6}
                          aria-hidden="true"
                        />
                        <input
                          ref={emailInputRef}
                          id="auth-email"
                          name="email"
                          type="email"
                          autoComplete="email"
                          required
                          disabled={formDisabled}
                          aria-invalid={Boolean(emailError)}
                          aria-describedby={emailError ? 'auth-email-error' : undefined}
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (emailError) setEmailError(null);
                            if (error) setError(null);
                          }}
                          placeholder="you@example.com"
                          className={`studio-input h-[44px] w-full rounded-[12px] pl-10 pr-4 text-[13.5px] ${
                            emailError ? '!border-[var(--danger)]/60 bg-[var(--danger-bg)]' : ''
                          }`}
                        />
                      </div>
                      {emailError && (
                        <p
                          id="auth-email-error"
                          role="alert"
                          className="flex items-center gap-1.5 text-[12px] text-[var(--danger)]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} aria-hidden="true" />
                          <span>{emailError}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {(!isRecoveryMode || isUpdatePasswordMode) && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="auth-password"
                          className="block text-[12px] font-medium text-[var(--ink-secondary)]"
                        >
                          {isUpdatePasswordMode
                            ? t('auth.newPasswordLabel')
                            : t('auth.passwordLabel')}
                        </label>
                        {mode === 'signin' && (
                          <button
                            type="button"
                            disabled={!configured || anyBusy}
                            onClick={() => switchMode('reset')}
                            className="text-[12px] font-medium text-[var(--muted)] underline-offset-4 transition-colors hover:text-[var(--accent)] hover:underline cursor-pointer disabled:text-[var(--text-muted)] disabled:cursor-not-allowed"
                          >
                            {t('auth.forgotPassword')}
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Lock
                          className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${
                            passwordError ? 'text-[var(--danger)]' : 'text-[var(--muted)]'
                          }`}
                          strokeWidth={1.6}
                          aria-hidden="true"
                        />
                        <input
                          id="auth-password"
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={
                            mode === 'signup' || isUpdatePasswordMode
                              ? 'new-password'
                              : 'current-password'
                          }
                          required
                          minLength={6}
                          disabled={formDisabled}
                          aria-invalid={Boolean(passwordError)}
                          aria-describedby={passwordError ? 'auth-password-error' : undefined}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (passwordError) setPasswordError(null);
                            if (error) setError(null);
                          }}
                          placeholder={
                            mode === 'signup' || isUpdatePasswordMode
                              ? 'At least 6 characters'
                              : 'Enter your password'
                          }
                          className={`studio-input h-[44px] w-full rounded-[12px] pl-10 pr-11 text-[13.5px] ${
                            passwordError ? '!border-[var(--danger)]/60 bg-[var(--danger-bg)]' : ''
                          }`}
                        />
                        <button
                          type="button"
                          disabled={!configured || anyBusy}
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="bq-icon-btn absolute right-0.5 top-1/2 h-10 w-10 -translate-y-1/2 rounded-[8px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer disabled:text-[var(--text-muted)] disabled:cursor-not-allowed lg:right-1 lg:h-9 lg:w-9"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {passwordError && (
                        <p
                          id="auth-password-error"
                          role="alert"
                          className="flex items-center gap-1.5 text-[12px] text-[var(--danger)]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} aria-hidden="true" />
                          <span>{passwordError}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {isUpdatePasswordMode && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="auth-confirm-password"
                        className="block text-[12px] font-medium text-[var(--ink-secondary)]"
                      >
                        {t('auth.confirmPasswordLabel')}
                      </label>
                      <div className="relative">
                        <Lock
                          className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${
                            confirmError ? 'text-[var(--danger)]' : 'text-[var(--muted)]'
                          }`}
                          strokeWidth={1.6}
                          aria-hidden="true"
                        />
                        <input
                          id="auth-confirm-password"
                          name="confirm-password"
                          type={showConfirmPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          minLength={6}
                          disabled={formDisabled}
                          aria-invalid={Boolean(confirmError)}
                          aria-describedby={confirmError ? 'auth-confirm-error' : undefined}
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            if (confirmError) setConfirmError(null);
                            if (error) setError(null);
                          }}
                          placeholder="Re-enter your new password"
                          className={`studio-input h-[44px] w-full rounded-[12px] pl-10 pr-11 text-[13.5px] ${
                            confirmError ? '!border-[var(--danger)]/60 bg-[var(--danger-bg)]' : ''
                          }`}
                        />
                        <button
                          type="button"
                          disabled={!configured || anyBusy}
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                          className="bq-icon-btn absolute right-0.5 top-1/2 h-10 w-10 -translate-y-1/2 rounded-[8px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer disabled:text-[var(--text-muted)] disabled:cursor-not-allowed lg:right-1 lg:h-9 lg:w-9"
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {confirmError && (
                        <p
                          id="auth-confirm-error"
                          role="alert"
                          className="flex items-center gap-1.5 text-[12px] text-[var(--danger)]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} aria-hidden="true" />
                          <span>{confirmError}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-[12px] border border-dotted border-[var(--danger)]/45 bg-[var(--danger-bg)] px-3.5 py-2.5 text-[12.5px] leading-snug text-[var(--danger)]"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.7} aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  )}

                  {message && (
                    <div
                      role="status"
                      className="flex items-start gap-2 rounded-[12px] border border-dotted border-[var(--ok)]/45 bg-[var(--ok-bg)] px-3.5 py-2.5 text-[12.5px] leading-snug text-[var(--ok)]"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.7} aria-hidden="true" />
                      <span>{message}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={formDisabled}
                    aria-busy={busy}
                    className={`studio-btn-primary flex h-[46px] w-full items-center justify-center gap-2 rounded-[12px] px-5 text-[13.5px] font-bold uppercase tracking-[0.02em] cursor-pointer ${
                      busy ? 'bq-btn-shimmer bq-btn-shimmer-accent !bg-[#232814] !text-[var(--accent)]' : ''
                    }`}
                  >
                    {busy && (
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} aria-hidden="true" />
                    )}
                    <span>{submitLabel}</span>
                  </button>
                </form>

                {!isUpdatePasswordMode && (
                  <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[12.5px]">
                    {mode === 'signin' && (
                      <button
                        type="button"
                        disabled={!configured || anyBusy}
                        onClick={() => switchMode('magic')}
                        className="min-h-[36px] text-[var(--muted)] underline-offset-4 transition-colors hover:text-[var(--ink)] hover:underline cursor-pointer disabled:text-[var(--text-muted)] disabled:cursor-not-allowed"
                      >
                        {t('auth.oneTimeLink')}
                      </button>
                    )}
                    {isRecoveryMode && (
                      <button
                        type="button"
                        disabled={!configured || anyBusy}
                        onClick={() => switchMode('signin')}
                        className="min-h-[36px] text-[var(--ink-secondary)] underline-offset-4 transition-colors hover:text-[var(--accent)] hover:underline cursor-pointer disabled:text-[var(--text-muted)] disabled:cursor-not-allowed"
                      >
                        {t('auth.returnToSignIn')}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <p className="mx-auto max-w-[356px] pt-2 text-center font-mono text-[11px] leading-snug text-[var(--text-muted)]">
            {t('auth.trustCue')}
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
