import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { AUTH_PREVIEW_SLIDES } from '../lib/visuals';
import { CornerBrackets, IconArrowRightSharp, IconBrandMark } from './StudioIcons';
import { Button, Modal } from './ui/Primitives';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  contextNote?: string;
}

type AuthTab = 'password' | 'signup' | 'magic';

export function AuthModal({ open, onClose, contextNote }: AuthModalProps) {
  const { configured, signInWithGoogle, signInWithEmail, signInWithPassword, signUpWithPassword } =
    useAuth();
  const [slideIdx, setSlideIdx] = useState(0);
  const [tab, setTab] = useState<AuthTab>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const slide = AUTH_PREVIEW_SLIDES[slideIdx];

  const clearFeedback = () => {
    setError(null);
    setNotice(null);
  };

  const handleGoogle = async () => {
    clearFeedback();
    setGoogleLoading(true);
    const res = await signInWithGoogle();
    setGoogleLoading(false);
    if (res.error) setError(res.error);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }

    if (tab === 'magic') {
      setSubmitting(true);
      const res = await signInWithEmail(cleanEmail);
      setSubmitting(false);
      if (res.error) setError(res.error);
      if (res.sent) setNotice('Check your inbox for the sign-in link.');
      return;
    }

    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    if (tab === 'password') {
      const res = await signInWithPassword(cleanEmail, password);
      setSubmitting(false);
      if (res.error) {
        setError(res.error);
      } else {
        onClose();
      }
    } else {
      const res = await signUpWithPassword(cleanEmail, password);
      setSubmitting(false);
      if (res.error) {
        setError(res.error);
      } else if (res.needsConfirmation) {
        setNotice('Account created. Confirm your email address to sign in.');
      } else {
        onClose();
      }
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Access boooqd" maxWidth="max-w-[520px]" hideHeader>
      <div className="flex flex-col bg-[var(--surface)]">
        {/* Top Widescreen Cinema Strip (replaces side-by-side split modal) */}
        <div className="relative h-36 overflow-hidden border-b border-[var(--border)] bg-[#090A0D]">
          <img
            src={slide.image}
            alt={slide.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-70"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#121419] via-black/35 to-black/30"
            aria-hidden="true"
          />
          <CornerBrackets />
          <div className="absolute bottom-3 left-5 right-5 flex items-end justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="text-[var(--accent)]">
                <IconBrandMark size={22} />
              </span>
              <div>
                <h2 className="text-[18px] font-extrabold font-display uppercase tracking-tight text-white leading-none">
                  boooqd Access
                </h2>
                <p className="text-[11px] text-[var(--muted)] mt-0.5">{slide.title}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {AUTH_PREVIEW_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  aria-label={s.tab}
                  className={`h-1.5 studio-transition cursor-pointer ${
                    idx === slideIdx ? 'w-5 bg-[var(--accent)]' : 'w-2 bg-white/30 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Auth Form Body */}
        <div className="p-6 space-y-5">
          <p className="text-[13px] text-[var(--muted)]">
            {contextNote || 'Sign in with email & password, magic link, or Google to use studio credits.'}
          </p>

          {!configured ? (
            <div className="flex items-start gap-2.5 p-3 rounded-[4px] bg-[var(--surface-2)] border border-[var(--border-strong)] text-[12px] text-[var(--muted)]">
              <AlertCircle
                className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>
                Auth environment keys are not configured in this preview. Set{' '}
                <span className="text-white font-medium">VITE_SUPABASE_URL</span> and{' '}
                <span className="text-white font-medium">VITE_SUPABASE_ANON_KEY</span> to enable live email/password testing.
              </span>
            </div>
          ) : null}

          {/* Mode Selector Tabs */}
          <div className="grid grid-cols-3 border border-[var(--border)] rounded-[4px] p-0.5 bg-[var(--rail)]">
            {(
              [
                { id: 'password', label: 'Sign in' },
                { id: 'signup', label: 'Create account' },
                { id: 'magic', label: 'Magic link' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  clearFeedback();
                }}
                className={`h-8 text-[12px] font-semibold rounded-[3px] studio-transition cursor-pointer whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-[var(--surface-2)] text-[var(--accent)]'
                    : 'text-[var(--muted)] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="auth-email"
                className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)] mb-1.5"
              >
                Email
              </label>
              <div className="relative">
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 pl-3.5 pr-10 rounded-[4px] bg-[var(--rail)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[14px] text-white placeholder:text-[var(--subtle)]"
                />
                <Mail
                  className="w-4 h-4 text-[var(--subtle)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
              </div>
            </div>

            {tab !== 'magic' ? (
              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={tab === 'signup' ? 'Minimum 6 characters' : 'Enter password'}
                    className="w-full h-11 pl-3.5 pr-10 rounded-[4px] bg-[var(--rail)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[14px] text-white placeholder:text-[var(--subtle)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center text-[var(--muted)] hover:text-white cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" strokeWidth={1.6} aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={1.6} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            ) : null}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full h-11 justify-between px-4"
              loading={submitting}
              disabled={!configured}
            >
              <span className="inline-flex items-center gap-2">
                {tab !== 'magic' ? <Lock className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" /> : null}
                <span>
                  {tab === 'password'
                    ? 'Sign in with password'
                    : tab === 'signup'
                      ? 'Create account'
                      : 'Send magic link'}
                </span>
              </span>
              <span className="pl-3 border-l border-black/20">
                <IconArrowRightSharp size={15} />
              </span>
            </Button>
          </form>

          {notice ? (
            <div className="flex items-center gap-2 text-[13px] text-[var(--success)]">
              <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{notice}</span>
            </div>
          ) : null}

          {error ? (
            <div className="flex items-center gap-2 text-[13px] text-[var(--danger)]">
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-[var(--subtle)]">
            <div className="flex-1 h-px bg-[var(--border)]" />
            <span>or</span>
            <div className="flex-1 h-px bg-[var(--border)]" />
          </div>

          <Button
            variant="secondary"
            size="md"
            className="w-full h-10"
            onClick={handleGoogle}
            loading={googleLoading}
            disabled={!configured}
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M21.8 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.46Z"
              />
              <path
                fill="#34A853"
                d="M12 22c2.76 0 5.08-.91 6.77-2.47l-3.3-2.56c-.92.62-2.1.98-3.47.98-2.67 0-4.93-1.8-5.74-4.22H2.85v2.64A10 10 0 0 0 12 22Z"
              />
              <path
                fill="#FBBC05"
                d="M6.26 13.73A5.97 5.97 0 0 1 5.94 12c0-.6.11-1.18.32-1.73V7.63H2.85A10 10 0 0 0 2 12c0 1.61.39 3.14 1.08 4.37l3.18-2.64Z"
              />
              <path
                fill="#EA4335"
                d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.98 14.76 2 12 2a10 10 0 0 0-9.15 5.63l3.41 2.64C7.07 7.85 9.33 6.05 12 6.05Z"
              />
            </svg>
            <span>Continue with Google</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
}
