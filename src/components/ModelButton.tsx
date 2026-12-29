import React from 'react';
import { ChevronDown } from 'lucide-react';
import { ModelLogo } from './ModelLogo';

export function ModelButton({
  kind,
  modelId,
  name,
  onClick,
  ariaLabel,
  className = '',
}: {
  kind: 'video' | 'image';
  modelId?: string | null;
  name: string;
  onClick: () => void;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel || `Choose ${kind} model: ${name}`}
      className={`studio-btn-secondary inline-flex h-[40px] max-w-full items-center gap-2 px-2.5 text-[13px] cursor-pointer ${className}`.trim()}
    >
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] bg-[var(--bg)]">
        <ModelLogo modelId={modelId} modelName={name} kind={kind} size={15} />
      </span>
      <span className="truncate font-semibold text-[var(--ink)]">{name}</span>
      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.8} aria-hidden="true" />
    </button>
  );
}
