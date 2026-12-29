import React from 'react';
import { Loader2 } from 'lucide-react';
import type { PrimaryActionState } from './studioUtils';

export function GenerateButton({
  state,
  loading = false,
  onClick,
  className = '',
}: {
  state: PrimaryActionState;
  loading?: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={state.disabled}
      className={`studio-btn-primary inline-flex h-12 w-full items-center justify-center gap-2 px-5 text-[15px] font-semibold tabular-nums cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${className}`.trim()}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" strokeWidth={1.75} aria-hidden="true" />}
      <span className="truncate">{state.label}</span>
    </button>
  );
}
