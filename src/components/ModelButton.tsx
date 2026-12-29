import React from 'react';
import { ChevronDown, Film, Image as ImageIcon } from 'lucide-react';

export function ModelButton({
  kind,
  name,
  onClick,
  ariaLabel,
  className = '',
}: {
  kind: 'video' | 'image';
  name: string;
  onClick: () => void;
  ariaLabel?: string;
  className?: string;
}) {
  const Icon = kind === 'video' ? Film : ImageIcon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel || `Choose ${kind} model: ${name}`}
      className={`studio-btn-secondary inline-flex min-h-[44px] max-w-full items-center gap-2 px-3 text-[14px] cursor-pointer sm:min-h-[40px] ${className}`.trim()}
    >
      <Icon className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.6} aria-hidden="true" />
      <span className="truncate font-medium text-[var(--ink)]">{name}</span>
      <ChevronDown className="h-4 w-4 shrink-0 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
    </button>
  );
}
