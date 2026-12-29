import React from 'react';
import { Film, Image as ImageIcon } from 'lucide-react';
import { resolveModelLogo } from '../lib/modelLogos';

export function ModelLogo({
  modelId,
  modelName,
  kind = 'video',
  size = 18,
  className = '',
  muted = false,
}: {
  modelId?: string | null;
  modelName?: string | null;
  kind?: 'video' | 'image';
  size?: number;
  className?: string;
  muted?: boolean;
}) {
  const logo = resolveModelLogo(modelId, modelName);

  if (logo) {
    return (
      <img
        src={logo.src}
        alt={logo.alt}
        width={size}
        height={size}
        decoding="async"
        loading="eager"
        referrerPolicy="no-referrer"
        style={{ width: `${size}px`, height: `${size}px` }}
        className={`shrink-0 select-none rounded-none object-contain ${
          muted ? 'opacity-50 grayscale' : ''
        } ${className}`.trim()}
      />
    );
  }

  const FallbackIcon = kind === 'video' ? Film : ImageIcon;
  return (
    <FallbackIcon
      style={{ width: `${size}px`, height: `${size}px` }}
      className={`shrink-0 ${muted ? 'text-[var(--text-muted)]' : 'text-[var(--accent)]'} ${className}`.trim()}
      strokeWidth={1.6}
      aria-hidden="true"
    />
  );
}
