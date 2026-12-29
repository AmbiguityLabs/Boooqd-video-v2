import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { CornerTicks } from './ui/CardPrimitives';

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`bq-skeleton ${className}`.trim()}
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
      className={`bq-card-enter relative flex flex-col items-center justify-center px-6 py-10 text-center ${
        borderless
          ? ''
          : 'bq-panel'
      }`.trim()}
    >
      {!borderless && <CornerTicks />}
      <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--ink)]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-[13.5px] text-[var(--muted)]">{description}</p>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="studio-btn-primary mt-5 inline-flex min-h-[44px] items-center justify-center px-5 text-[13.5px] cursor-pointer sm:min-h-[40px]"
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
      className="bq-card-enter flex flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border border-dotted border-[var(--danger)]/40 bg-[var(--danger-bg)] px-5 py-5 text-center shadow-[inset_0_1px_0_rgba(248,113,113,0.12)] sm:flex-row sm:justify-between sm:text-left"
    >
      <div className="flex items-start gap-2.5 text-[13.5px] text-[var(--danger)]">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.7} aria-hidden="true" />
        <span>{message}</span>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="bq-chip min-h-[44px] shrink-0 px-4 text-[13px] cursor-pointer sm:min-h-[38px]"
      >
        <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        <span>{retryLabel}</span>
      </button>
    </div>
  );
}
