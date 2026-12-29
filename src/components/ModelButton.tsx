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
      className={`studio-btn-secondary inline-flex min-h-[44px] max-w-full items-center gap-2.5 px-3 text-[14px] cursor-pointer sm:min-h-[40px] ${className}`.trim()}
    >
      <ModelLogo modelId={modelId} modelName={name} kind={kind} size={18} />
      <span className="truncate font-medium text-[var(--ink)]">{name}</span>
      <ChevronDown className="h-4 w-4 shrink-0 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
    </button>
  );
}
