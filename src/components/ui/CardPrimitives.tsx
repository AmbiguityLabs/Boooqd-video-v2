import React from 'react';

/**
 * Machined corner L-ticks that echo the homepage flagship spotlight frame.
 * Kept purely decorative and pointer-events-none so they never intercept clicks.
 */
export function CornerTicks({
  accent = false,
  className = '',
}: {
  accent?: boolean;
  className?: string;
}) {
  const color = accent ? 'border-[var(--accent)]/60' : 'border-white/22';
  return (
    <span aria-hidden="true" className={`pointer-events-none absolute inset-0 z-10 ${className}`}>
      <span className={`absolute left-2.5 top-2.5 h-2.5 w-2.5 border-l border-t ${color}`} />
      <span className={`absolute right-2.5 top-2.5 h-2.5 w-2.5 border-r border-t ${color}`} />
      <span className={`absolute bottom-2.5 left-2.5 h-2.5 w-2.5 border-b border-l ${color}`} />
      <span className={`absolute bottom-2.5 right-2.5 h-2.5 w-2.5 border-b border-r ${color}`} />
    </span>
  );
}

/**
 * Returns the CSS custom property used by `.bq-card-enter` to stagger
 * GPU-composited card entrances smoothly (capped so long lists stay snappy).
 */
export function staggerStyle(index: number): React.CSSProperties {
  return { '--i': Math.max(0, Math.min(index, 10)) } as React.CSSProperties;
}
