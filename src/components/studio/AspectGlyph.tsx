import React from 'react';

export function AspectGlyph({
  ratio,
  active = false,
  className = '',
}: {
  ratio: string;
  active?: boolean;
  className?: string;
}) {
  const parts = ratio.split(':').map((n) => Number(n));
  const rawW = parts.length === 2 && parts[0] > 0 ? parts[0] : 16;
  const rawH = parts.length === 2 && parts[1] > 0 ? parts[1] : 9;
  const maxDim = Math.max(rawW, rawH);
  const w = Math.max(6, Math.round((rawW / maxDim) * 16));
  const h = Math.max(6, Math.round((rawH / maxDim) * 16));

  return (
    <span
      aria-hidden="true"
      className={`inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center ${className}`.trim()}
    >
      <span
        style={{ width: `${w}px`, height: `${h}px` }}
        className={`block rounded-[2px] border border-dotted transition-colors ${
          active ? 'border-[var(--accent)] bg-[var(--accent)]/15' : 'border-white/40 bg-transparent'
        }`}
      />
    </span>
  );
}
