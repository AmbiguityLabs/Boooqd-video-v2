import React from 'react';
import { Loader2 } from 'lucide-react';
import type { PrimaryActionState } from './studioUtils';

export function GenerateButton({
  state,
  loading,
  onClick,
}: {
  state: PrimaryActionState;
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={state.disabled}
      className="studio-btn-primary inline-flex h-[52px] w-full items-center justify-center gap-2 px-5 font-mono text-[14px] font-semibold tabular-nums cursor-pointer"
    >
      {loading && (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" strokeWidth={1.75} aria-hidden="true" />
      )}
      <span>{state.label}</span>
    </button>
  );
}
