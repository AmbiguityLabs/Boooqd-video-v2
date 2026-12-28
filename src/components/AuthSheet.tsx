import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Mail } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { GlassSheet } from './ShellChrome';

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
  const [mode, setMode] = useState<'signin' | 'signup' | 'magic'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      if (mode === 'magic') {
        const res = await signInWithEmail(email.trim());
        if (res.error) setError(res.error);
        else if (res.sent) setMessage('Check your email for the sign-in link.');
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

  return (
    <GlassSheet open={open} title="Sign in to boooqd" onClose={onClose}>
      <div className="space-y-4">
        {note && (
          <p className="rounded-2xl bg-[var(--surface-subtle)] px-4 py-3 text-[13px] text-[var(--muted)]">
            {note}
          </p>
        )}

        {!configured && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-[13px] text-amber-700 dark:text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Preview mode: Supabase auth keys are not set in this local environment.</span>
          </div>
        )}

        <button
          type="button"
          disabled={busy || !configured}
          onClick={async () => {
            setError(null);
            setBusy(true);
            const res = await signInWithGoogle();
            if (res.error) setError(res.error);
            setBusy(false);
          }}
          className="touch-press flex h-12 w-full items-center justify-center rounded-full bg-[var(--ink)] text-[14px] font-bold text-[var(--bg)] disabled:opacity-50 cursor-pointer"
        >
          Continue with Google
        </button>

        <div className="flex rounded-full bg-[var(--surface-subtle)] p-1">
          {(['signin', 'signup', 'magic'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError(null);
                setMessage(null);
              }}
              className={`flex-1 rounded-full py-2 text-[12.5px] font-semibold transition-colors cursor-pointer ${
                mode === m
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              {m === 'signin' ? 'Sign in' : m === 'signup' ? 'Create' : 'Magic link'}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative">
            <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-12 w-full rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] pl-11 pr-4 text-[14px] text-[var(--ink)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          {mode !== 'magic' && (
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="h-12 w-full rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-4 text-[14px] text-[var(--ink)] placeholder:text-[var(--text-muted)]"
            />
          )}

          {error && (
            <p className="rounded-2xl bg-[var(--danger-bg)] px-4 py-2.5 text-[13px] text-[var(--danger)]">
              {error}
            </p>
          )}
          {message && (
            <p className="flex items-center gap-2 rounded-2xl bg-[var(--ok-bg)] px-4 py-2.5 text-[13px] text-[var(--ok)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || !configured}
            className="liquid-glass-cta h-12 w-full text-[14px] disabled:opacity-50 cursor-pointer"
          >
            {busy
              ? 'Please wait…'
              : mode === 'magic'
                ? 'Send sign-in link'
                : mode === 'signup'
                  ? 'Create account'
                  : 'Sign in'}
          </button>
        </form>
      </div>
    </GlassSheet>
  );
}
