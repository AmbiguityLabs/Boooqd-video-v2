import React from 'react';
import { Loader2 } from 'lucide-react';
import type { PrimaryActionState } from './studioUtils';

export function GenerateButton({
  state,
  loading,
  stacked = false,
  className = '',
  onClick,
}: {
  state: PrimaryActionState;
  loading: boolean;
  /** Higgsfield Image Studio stacked tall button: uppercase verb over tabular cost */
  stacked?: boolean;
  className?: string;
  onClick: () => void;
}) {
  if (stacked) {
    const parts = state.label.split(' · ');
    const mainLabel = parts[0] || state.label;
    const costLabel = parts.length > 1 ? parts.slice(1).join(' · ') : null;

    return (
      <button
        type="button"
        onClick={onClick}
        disabled={state.disabled}
        className={`studio-btn-primary inline-flex min-h-[52px] w-full flex-col items-center justify-center gap-0.5 px-5 py-2 leading-none cursor-pointer ${className}`.trim()}
      >
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-extrabold uppercase tracking-[0.04em]">
          {loading && (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" strokeWidth={2.2} aria-hidden="true" />
          )}
          <span>{mainLabel}</span>
        </span>
        {costLabel && (
          <span className="font-mono text-[11px] font-semibold tabular-nums opacity-80">
            {costLabel}
          </span>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={state.disabled}
      className={`studio-btn-primary inline-flex h-[46px] w-full items-center justify-center gap-2 px-5 font-mono text-[13.5px] font-bold tabular-nums cursor-pointer ${className}`.trim()}
    >
      {loading && (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" strokeWidth={2} aria-hidden="true" />
      )}
      <span>{state.label}</span>
    </button>
  );
}
