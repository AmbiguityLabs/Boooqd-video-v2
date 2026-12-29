import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { REIKAI_POSTER_CARDS } from '../lib/reikaiAssets';
import { BrandLogo } from './BrandLogo';
import { CalligraphicFlourish, GuillochePattern, ViewfinderCorners } from './MotionChrome';

type AuthMode = 'signin' | 'signup' | 'magic';

const AUTH_MODES: { id: AuthMode; label: string }[] = [
  { id: 'signin', label: 'Sign in' },
  { id: 'signup', label: 'Create' },
  { id: 'magic', label: 'Email link' },
];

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

function passwordStrength(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: '', color: 'rgba(255,255,255,0.12)' };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) return { score: 0.28, label: 'Weak', color: 'var(--danger)' };
  if (score === 2) return { score: 0.54, label: 'Fair', color: 'var(--warn)' };
  if (score === 3) return { score: 0.78, label: 'Good', color: 'rgba(214,232,255,0.9)' };
  return { score: 1, label: 'Strong', color: 'var(--ok)' };
}

/** Full-frame pure OLED Sign-In / Create / Email Link experience (zero pop-up modal) */
export function AuthSheet({
  open,
  note,
  onClose,
}: {
  open: boolean;
  note?: string | null;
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

  const [plateIdx, setPlateIdx] = useState(0);
  const [platePaused, setPlatePaused] = useState(false);
  const [failedPlates, setFailedPlates] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open || platePaused || REIKAI_POSTER_CARDS.length <= 1) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setPlateIdx((prev) => (prev + 1) % REIKAI_POSTER_CARDS.length);
      }
    }, 6000);
    return () => window.clearInterval(id);
  }, [open, platePaused, plateIdx]);

  if (!open) return null;

  const activePlate = REIKAI_POSTER_CARDS[plateIdx];
  const activeTabIndex = AUTH_MODES.findIndex((m) => m.id === mode);
  const pwStrength = mode === 'signup' ? passwordStrength(password) : null;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      if (mode === 'magic') {
        const res = await signInWithEmail(email.trim());
        if (res.error) setError(res.error);
        else if (res.sent) setMessage('Check your email for the one-time sign-in link.');
      } else if (mode === 'signup') {
        const res = await signUpWithPassword(email.trim(), password);
        if (res.error) setError(res.error);
        else if (res.needsConfirmation) setMessage('Confirmation email sent. Verify to continue.');
        else onClose();
      } else {
        const res = await signInWithPassword(email.trim(), password);
        if (res.error) setError(res.error);
        else onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setMessage(null);
    setGoogleBusy(true);
    try {
      const res = await signInWithGoogle();
      if (res.error) setError(res.error);
    } finally {
      setGoogleBusy(false);
    }
  };

  const anyBusy = busy || googleBusy;

  return (
    <div
      className="anim-screen-enter fixed inset-0 z-50 h-[100dvh] w-full bg-black text-white overflow-y-auto lg:overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to boooqd"
    >
      <div className="flex min-h-[100dvh] w-full flex-col lg:h-[100dvh] lg:grid lg:grid-cols-[1.12fr_1fr]">
        {/* Full-Height Left Cinema Reel (full-width banner on mobile/tablet, full-height edge-to-edge on desktop) */}
        <section
          className="group relative h-[220px] sm:h-[280px] lg:h-full w-full shrink-0 overflow-hidden bg-black lg:border-r lg:border-white/[0.08]"
          onMouseEnter={() => setPlatePaused(true)}
          onMouseLeave={() => setPlatePaused(false)}
        >
          {REIKAI_POSTER_CARDS.map((card, idx) => {
            const isCurrent = idx === plateIdx;
            if (failedPlates[card.id]) {
              return (
                <div
                  key={card.id}
                  className={`absolute inset-0 bg-gradient-to-br from-[#101622] via-[#06070a] to-black transition-opacity duration-700 ${
                    isCurrent ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                >
                  <GuillochePattern />
                </div>
              );
            }
            return (
              <img
                key={card.id}
                src={card.image}
                alt={card.title}
                referrerPolicy="no-referrer"
                onError={() => setFailedPlates((prev) => ({ ...prev, [card.id]: true }))}
                className={`absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isCurrent
                    ? 'opacity-100 scale-100'
                    : 'opacity-0 scale-[1.04] pointer-events-none'
                }`}
              />
            );
          })}

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/92 via-black/38 to-black/35" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/20 via-transparent to-black/35" />

          <div className="hidden lg:block">
            <ViewfinderCorners subtle />
          </div>

          {/* Top Bar inside Artwork Panel */}
          <div className="absolute inset-x-4 top-4 sm:inset-x-6 sm:top-6 lg:inset-x-10 lg:top-8 z-10 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center gap-2 rounded-[11px] border border-white/[0.16] bg-black/55 px-3.5 text-[13px] font-medium text-white backdrop-blur-md hover:bg-black/75 transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </button>

            <div className="flex items-center gap-2.5">
              <BrandLogo className="h-6 w-6 shrink-0" />
              <span className="text-[16px] font-bold tracking-[-0.025em] text-white whitespace-nowrap">
                boooqd
              </span>
            </div>
          </div>

          {/* Mobile bottom title */}
          <div className="absolute inset-x-5 bottom-5 sm:inset-x-6 z-10 lg:hidden">
            <p className="font-calligraphy italic text-[28px] leading-none text-white">
              Turn stillness into cinema.
            </p>
          </div>

          {/* Desktop full-frame editorial bottom bar */}
          <div className="hidden lg:flex absolute inset-x-10 bottom-10 z-10 flex-col gap-6">
            <div className="max-w-lg space-y-3">
              <p className="font-calligraphy italic text-[46px] xl:text-[54px] leading-[1.04] text-white text-balance">
                Turn stillness into{' '}
                <span className="text-white/85">cinema.</span>
              </p>
              <p className="max-w-[38ch] text-[15px] leading-relaxed text-zinc-300">
                Prepaid AI video and image studio with transparent BDT credits via bKash, Nagad, and Rocket.
              </p>
            </div>

            <div className="space-y-3 border-t border-white/[0.14] pt-5">
              <div className="flex items-center justify-between gap-4 text-[13px] text-zinc-300">
                <span className="truncate font-medium text-white">{activePlate.title}</span>
                <span className="shrink-0 font-mono text-[12px] text-zinc-400 tabular-nums">
                  {activePlate.aspectRatio}
                </span>
              </div>

              <div className="flex items-center gap-2" role="tablist" aria-label="Featured frames">
                {REIKAI_POSTER_CARDS.map((card, idx) => {
                  const isActive = idx === plateIdx;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`Preview ${card.title}`}
                      onClick={() => setPlateIdx(idx)}
                      className={`relative h-[3px] flex-1 overflow-hidden rounded-full transition-colors cursor-pointer ${
                        isActive ? 'bg-white/28' : 'bg-white/15 hover:bg-white/30'
                      }`}
                    >
                      {isActive && (
                        <span
                          key={`${card.id}-${platePaused ? 'p' : 'r'}`}
                          className="anim-slide-bar absolute inset-0 rounded-full bg-white"
                          style={{ animationPlayState: platePaused ? 'paused' : 'running' }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Full-Height Right Pure OLED Auth Workspace */}
        <section
          className="relative flex flex-1 flex-col justify-center bg-black px-5 py-8 sm:px-10 lg:px-16 xl:px-24 lg:overflow-y-auto"
          onFocusCapture={() => setPlatePaused(true)}
          onBlurCapture={() => setPlatePaused(false)}
        >
          <div className="mx-auto w-full max-w-[440px] space-y-6 pb-[max(24px,env(safe-area-inset-bottom))]">
            {/* Editorial Headline */}
            <header>
              <h1 className="animate-calligraphy-rise text-[30px] sm:text-[36px] font-bold leading-[1.08] tracking-[-0.03em] text-white text-balance">
                {mode === 'signup' ? (
                  <>
                    Open your{' '}
                    <span className="font-calligraphy italic font-medium text-[1.16em] tracking-[-0.01em] text-white/95">
                      studio
                    </span>
                  </>
                ) : mode === 'magic' ? (
                  <>
                    Passwordless{' '}
                    <span className="font-calligraphy italic font-medium text-[1.16em] tracking-[-0.01em] text-white/95">
                      access
                    </span>
                  </>
                ) : (
                  <>
                    Return to the{' '}
                    <span className="font-calligraphy italic font-medium text-[1.16em] tracking-[-0.01em] text-white/95">
                      studio
                    </span>
                  </>
                )}
              </h1>
              <CalligraphicFlourish className="mt-2 h-3 w-32" />
              <p className="mt-2.5 text-[14px] leading-relaxed text-zinc-400">
                {note ||
                  (mode === 'signup'
                    ? 'Pay per generation in BDT. No monthly lock-in.'
                    : mode === 'magic'
                      ? 'We will send a secure one-time link to your inbox.'
                      : 'Sign in to access your workspace, library, and wallet.')}
              </p>
            </header>

            {!configured && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[var(--warn)]/25 bg-[var(--warn-bg)] px-4 py-3 text-[13px] text-[var(--warn)]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Account sign-in is unavailable in this preview environment.</span>
              </div>
            )}

            {/* Google SSO */}
            <button
              type="button"
              disabled={anyBusy || !configured}
              onClick={() => void handleGoogle()}
              className="studio-btn-secondary chroma-sweep group flex h-12 w-full items-center justify-between px-5 text-[14px] font-medium disabled:opacity-50 cursor-pointer"
            >
              <span className="flex items-center gap-3">
                {googleBusy ? (
                  <Loader2 className="h-[18px] w-[18px] animate-spin text-zinc-300" />
                ) : (
                  <GoogleMark />
                )}
                <span>Continue with Google</span>
              </span>
              <ArrowRight className="h-4 w-4 text-zinc-500 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-white" />
            </button>

            {/* Hairline Divider */}
            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-white/[0.08]" />
              <span className="text-[12px] text-zinc-500">or continue with email</span>
              <span className="h-px flex-1 bg-white/[0.08]" />
            </div>

            {/* Minimal Sliding Underline Tabs */}
            <div
              role="tablist"
              aria-label="Sign-in method"
              className="relative grid grid-cols-3 border-b border-white/[0.09]"
            >
              {AUTH_MODES.map((tab) => {
                const isActive = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => switchMode(tab.id)}
                    className={`h-11 text-[13.5px] whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                      isActive ? 'font-semibold text-white' : 'font-medium text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-[-1px] left-0 h-[1.5px] w-1/3 bg-gradient-to-r from-[#cfe3ff] via-white to-[#ffecd6] transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ transform: `translate3d(${activeTabIndex * 100}%, 0, 0)` }}
              />
            </div>

            {/* Form Body */}
            <form key={mode} onSubmit={handleSubmit} className="anim-auth-swap space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-[12.5px] font-medium text-zinc-400">
                  Email address
                </label>
                <div className="group relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 transition-colors group-focus-within:text-white" />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="studio-input h-12 w-full pl-11 pr-4 text-[14.5px]"
                  />
                </div>
              </div>

              {mode !== 'magic' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="auth-password" className="text-[12.5px] font-medium text-zinc-400">
                      Password
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => switchMode('magic')}
                        className="text-[12px] font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
                      >
                        Send email link instead
                      </button>
                    )}
                  </div>
                  <div className="group relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 transition-colors group-focus-within:text-white" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter password'}
                      className="studio-input h-12 w-full pl-11 pr-12 text-[14.5px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {pwStrength && password.length > 0 && (
                    <div className="flex items-center gap-2.5 pt-1">
                      <div className="h-[2.5px] flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                        <div
                          className="h-full w-full origin-left rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                          style={{
                            transform: `scaleX(${pwStrength.score})`,
                            backgroundColor: pwStrength.color,
                          }}
                        />
                      </div>
                      <span
                        className="text-[11.5px] font-medium tabular-nums"
                        style={{ color: pwStrength.color }}
                      >
                        {pwStrength.label}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[var(--danger)]/25 bg-[var(--danger-bg)] px-3.5 py-2.5 text-[13px] text-[var(--danger)]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {message && (
                <div className="anim-seal-stamp flex items-start gap-2.5 rounded-xl border border-[var(--ok)]/28 bg-[var(--ok-bg)] px-3.5 py-3 text-[13px] text-[var(--ink)]">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--ok)]/40 bg-[var(--ok)]/15 text-[var(--ok)]">
                    <svg
                      viewBox="0 0 20 20"
                      fill="none"
                      className="anim-check-draw h-3.5 w-3.5"
                      aria-hidden="true"
                    >
                      <path
                        d="M4.5 10.5L8.2 14.2L15.5 6.5"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <span className="leading-snug">{message}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={anyBusy || !configured}
                className="studio-btn-primary chroma-sweep group flex h-12 w-full items-center justify-center gap-2 px-6 text-[14.5px] disabled:opacity-50 cursor-pointer"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {busy
                    ? 'Please wait…'
                    : mode === 'magic'
                      ? 'Send sign-in link'
                      : mode === 'signup'
                        ? 'Create account'
                        : 'Sign in'}
                </span>
                {!busy && (
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                )}
              </button>
            </form>

            {/* Quiet unboxed security reassurance */}
            <div className="flex items-center justify-center gap-1.5 pt-2 text-[12px] text-zinc-500">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <span>Protected sign-in · bKash, Nagad &amp; Rocket ready</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
