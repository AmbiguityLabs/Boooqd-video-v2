import React, { useEffect, useState } from 'react';

type BackdropVariant = 'hero' | 'studio' | 'archive' | 'vault' | 'threshold';

interface AmbientBackdropProps {
  src: string;
  position?: string;
  variant?: BackdropVariant;
  opacityClass?: string;
  className?: string;
}

const VARIANT_MASK_CLASS: Record<BackdropVariant, string> = {
  hero: 'ambient-mask-hero',
  studio: 'ambient-mask-studio',
  archive: 'ambient-mask-archive',
  vault: 'ambient-mask-vault',
  threshold: 'ambient-mask-threshold',
};

const VARIANT_WASH_CLASS: Record<BackdropVariant, string> = {
  hero: 'bg-[radial-gradient(ellipse_78%_56%_at_50%_18%,rgba(0,0,0,0.08)_0%,rgba(0,0,0,0.52)_58%,rgba(0,0,0,0.98)_100%)]',
  studio:
    'bg-[radial-gradient(ellipse_70%_58%_at_50%_38%,rgba(0,0,0,0.18)_0%,rgba(0,0,0,0.68)_60%,rgba(0,0,0,0.98)_100%)]',
  archive:
    'bg-[linear-gradient(to_bottom,rgba(0,0,0,0.28)_0%,rgba(0,0,0,0.58)_42%,rgba(0,0,0,0.96)_100%)]',
  vault:
    'bg-[radial-gradient(ellipse_76%_54%_at_50%_24%,rgba(0,0,0,0.14)_0%,rgba(0,0,0,0.64)_58%,rgba(0,0,0,0.98)_100%)]',
  threshold:
    'bg-[radial-gradient(ellipse_85%_72%_at_38%_46%,rgba(0,0,0,0.12)_0%,rgba(0,0,0,0.68)_66%,rgba(0,0,0,0.96)_100%)]',
};

/**
 * Full-bleed translucent cinematic canvas that dissolves softly into pure OLED
 * black beneath foreground surfaces so each screen breathes with its own art.
 */
export function AmbientBackdrop({
  src,
  position = '50% 50%',
  variant = 'studio',
  opacityClass = 'opacity-45',
  className = '',
}: AmbientBackdropProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden select-none ${className}`}
    >
      <div className={`relative h-full w-full ${VARIANT_MASK_CLASS[variant]}`}>
        <img
          key={src}
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          style={{ objectPosition: position }}
          className={`ambient-bloom h-full w-full scale-[1.06] object-cover blur-[18px] saturate-[1.12] ${opacityClass}`}
        />
      </div>
      <div className={`absolute inset-0 ${VARIANT_WASH_CLASS[variant]}`} />
    </div>
  );
}
