import React from 'react';

export function GoogleIcon({
  name,
  filled = false,
  size = 21,
  weight,
  className = '',
}: {
  name: string;
  filled?: boolean;
  size?: number;
  weight?: number;
  className?: string;
}) {
  const resolvedWeight = weight ?? (filled ? 500 : 400);
  const opticalSize = Math.min(48, Math.max(20, Math.round(size)));

  return (
    <span
      aria-hidden="true"
      className={`material-symbols-rounded select-none leading-none transition-all duration-150 ${className}`.trim()}
      style={{
        fontSize: `${size}px`,
        fontVariationSettings: `'FILL' ${filled ? 1 : 0}, 'wght' ${resolvedWeight}, 'GRAD' 0, 'opsz' ${opticalSize}`,
      }}
    >
      {name}
    </span>
  );
}
