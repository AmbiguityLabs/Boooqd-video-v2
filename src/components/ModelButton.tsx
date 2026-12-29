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
      className={`inline-flex h-[40px] max-w-full items-center gap-2 border-0 bg-transparent px-2 text-[13px] transition-colors hover:bg-white/[0.06] cursor-pointer rounded-[8px] ${className}`.trim()}
    >
      <ModelLogo modelId={modelId} modelName={name} kind={kind} size={18} />
      <span className="truncate font-semibold text-[var(--ink)]">{name}</span>
      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.8} aria-hidden="true" />
    </button>
  );
}
