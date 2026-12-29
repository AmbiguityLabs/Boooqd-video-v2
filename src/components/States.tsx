import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-[var(--radius-control)] bg-[var(--surface-subtle)] ${className}`.trim()}
    />
  );
}

export function EmptyState({
  title,
  description,
  action,
  borderless = false,
}: {
  title: string;
  description: string;
  action?: { label: string; onClick: () => void };
  borderless?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center px-6 py-10 text-center ${
        borderless
          ? ''
          : 'rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)]'
      }`.trim()}
    >
      <h3 className="text-[16px] font-semibold text-[var(--ink)]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-[14px] text-[var(--muted)]">{description}</p>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="studio-btn-primary mt-5 inline-flex min-h-[44px] items-center justify-center px-5 text-[14px] cursor-pointer sm:min-h-[40px]"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  retryLabel = 'Retry',
}: {
  message: string;
  onRetry: () => void;
  retryLabel?: string;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius-panel)] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-6 py-8 text-center sm:flex-row sm:justify-between sm:text-left"
    >
      <div className="flex items-start gap-2.5 text-[14px] text-[var(--danger)]">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
        <span>{message}</span>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="studio-btn-secondary inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 px-4 text-[14px] cursor-pointer sm:min-h-[40px]"
      >
        <RefreshCw className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
        <span>{retryLabel}</span>
      </button>
    </div>
  );
}
