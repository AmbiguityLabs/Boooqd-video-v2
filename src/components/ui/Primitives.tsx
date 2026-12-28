import React, { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2, Clock, Loader2, RefreshCw, X } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'white' | 'accent' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  className = '',
  disabled,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap shrink-0 rounded-[4px] studio-transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed';

  const sizeCls =
    size === 'sm'
      ? 'h-9 px-3.5 text-[12px]'
      : size === 'lg'
        ? 'h-12 px-5 text-[13px]'
        : 'h-10 px-4 text-[13px]';

  const varCls =
    variant === 'primary' || variant === 'white'
      ? 'bg-[var(--cta-bg)] text-[var(--cta-text)] hover:bg-[var(--accent)] hover:text-[var(--accent-text)] font-bold'
      : variant === 'accent'
        ? 'bg-[var(--accent)] text-[var(--accent-text)] hover:bg-[var(--accent-hover)] font-bold'
        : variant === 'danger'
          ? 'bg-[var(--raised)] text-[var(--danger)] border border-[var(--danger)]/35 hover:bg-[var(--danger)]/10'
          : variant === 'ghost'
            ? 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-white/[0.06] font-medium'
            : 'bg-[var(--surface-2)] text-[var(--text)] border border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-[var(--raised)] font-medium';

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${base} ${sizeCls} ${varCls} ${className}`}
      {...rest}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" strokeWidth={2} aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

interface ChipButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

export function ChipButton({ active = false, className = '', children, type = 'button', ...rest }: ChipButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-[4px] text-[12px] font-medium whitespace-nowrap shrink-0 border studio-transition cursor-pointer ${
        active
          ? 'bg-[var(--text)] text-[#0C0D10] border-[var(--text)] font-semibold'
          : 'bg-transparent text-[var(--muted)] border-[var(--border)] hover:text-[var(--text)] hover:border-[var(--border-strong)]'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Panel({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={`bg-[var(--surface)] border border-[var(--border)] rounded-[6px] ${className}`}>
      {children}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`quiet-skeleton rounded-[4px] ${className}`} aria-hidden="true" />;
}

export function StatusLabel({
  status,
  elapsed,
}: {
  status: 'queued' | 'sending' | 'running' | 'done' | 'failed' | 'paid' | 'pending';
  elapsed?: string;
}) {
  if (status === 'done' || status === 'paid') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--success)]">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>{status === 'paid' ? 'Paid' : 'Done'}</span>
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--danger)]">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>Failed</span>
      </span>
    );
  }
  if (status === 'running' || status === 'sending') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--accent)] tabular-nums">
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>{elapsed ? `Running · ${elapsed}` : 'Running'}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--muted)] tabular-nums">
      <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{status === 'pending' ? 'Pending' : elapsed ? `Queued · ${elapsed}` : 'Queued'}</span>
    </span>
  );
}

export function EmptyState({
  icon,
  message,
  actionLabel,
  onAction,
}: {
  icon?: React.ReactNode;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-4 py-12 px-6">
      {icon ? <div className="text-[var(--muted)]">{icon}</div> : null}
      <p className="text-[14px] text-[var(--muted)] max-w-sm">{message}</p>
      {actionLabel && onAction ? (
        <Button variant="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-4 py-10 px-6 bg-[var(--surface)] border border-[var(--border)] rounded-[6px]">
      <AlertCircle className="w-5 h-5 text-[var(--danger)]" strokeWidth={1.75} aria-hidden="true" />
      <p className="text-[14px] text-[var(--text)] max-w-md">{message}</p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          <RefreshCw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          Retry
        </Button>
      ) : null}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  maxWidth = 'max-w-md',
  hideHeader = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  maxWidth?: string;
  hideHeader?: boolean;
  children: React.ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevActive = document.activeElement as HTMLElement | null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'Tab' && containerRef.current) {
        const focusables = containerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const timer = window.setTimeout(() => {
      const firstInput = containerRef.current?.querySelector<HTMLElement>('input, button');
      firstInput?.focus();
    }, 30);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(timer);
      prevActive?.focus?.();
    };
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/82 backdrop-blur-[3px] p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={containerRef}
        className={`relative w-full ${maxWidth} bg-[var(--surface)] border border-[var(--border-strong)] rounded-t-[8px] md:rounded-[6px] studio-shadow animate-sheet md:animate-popover max-h-[92dvh] overflow-y-auto`}
      >
        {hideHeader ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-3 right-3 z-20 w-8 h-8 inline-flex items-center justify-center rounded-[4px] bg-black/65 border border-white/20 text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] studio-transition cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : (
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)]">
            <h2 className="text-[15px] font-bold text-[var(--text)] font-display uppercase tracking-wide">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-8 h-8 inline-flex items-center justify-center rounded-[4px] text-[var(--muted)] hover:text-[var(--text)] hover:bg-white/[0.08] studio-transition cursor-pointer"
            >
              <X className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        )}
        <div className={hideHeader ? '' : 'p-5'}>{children}</div>
      </div>
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/78 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md h-full bg-[var(--surface)] border-l border-[var(--border-strong)] studio-shadow animate-drawer flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)] shrink-0">
          <h2 className="text-[15px] font-bold text-[var(--text)] font-display uppercase tracking-wide">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="w-8 h-8 inline-flex items-center justify-center rounded-[4px] text-[var(--muted)] hover:text-[var(--text)] hover:bg-white/[0.08] studio-transition cursor-pointer"
          >
            <X className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}
