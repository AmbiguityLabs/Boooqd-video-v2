import React, { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../lib/motion';

/**
 * Direct-DOM rAF scroll progress chromographic hairline.
 * Writes transform: scaleX(...) directly to the DOM ref for zero React re-renders (120fps on Android/iOS).
 */
export function ScrollProgressRail() {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let rafId = 0;
    let ticking = false;

    const update = () => {
      ticking = false;
      const el = barRef.current;
      if (!el) return;
      const doc = document.documentElement;
      const maxScroll = Math.max(doc.scrollHeight - window.innerHeight, 1);
      const progress = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      el.style.transform = `scaleX(${progress.toFixed(4)})`;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] overflow-hidden bg-transparent"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left"
        style={{
          transform: 'scaleX(0)',
          background:
            'linear-gradient(90deg, rgba(190,220,255,0.45) 0%, rgba(255,255,255,0.92) 55%, rgba(255,232,204,0.68) 100%)',
        }}
      />
    </div>
  );
}

/** Delicate single-stroke calligraphic ornamental divider (draws once when revealed) */
export function CalligraphicDivider({
  visible = true,
  className = '',
}: {
  visible?: boolean;
  className?: string;
}) {
  return (
    <div aria-hidden="true" className={`flex items-center justify-center gap-4 ${className}`}>
      <span
        className={`h-px flex-1 bg-gradient-to-r from-transparent via-white/[0.14] to-white/[0.24] transition-transform duration-700 origin-right ${
          visible ? 'scale-x-100' : 'scale-x-0'
        }`}
      />
      <svg
        width="56"
        height="16"
        viewBox="0 0 56 16"
        fill="none"
        className={`shrink-0 text-white/60 ${visible ? 'glyph-draw-active' : 'glyph-draw-idle'}`}
      >
        <path
          d="M2 8C10 8 14 2 22 8C26 11 30 11 34 8C42 2 46 8 54 8"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinecap="round"
          pathLength="100"
        />
        <circle cx="28" cy="8" r="1.6" fill="currentColor" />
      </svg>
      <span
        className={`h-px flex-1 bg-gradient-to-l from-transparent via-white/[0.14] to-white/[0.24] transition-transform duration-700 origin-left ${
          visible ? 'scale-x-100' : 'scale-x-0'
        }`}
      />
    </div>
  );
}

/** Minimal calligraphic ink flourish placed under editorial display headlines */
export function CalligraphicFlourish({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 180 14"
      fill="none"
      className={`pointer-events-none select-none overflow-visible glyph-draw-flourish ${className}`}
    >
      <path
        d="M2 9.5C36 2.5 76 12 118 5.5C142 2 162 5 178 3"
        stroke="url(#flourish-chroma)"
        strokeWidth="1.25"
        strokeLinecap="round"
        pathLength="100"
      />
      <defs>
        <linearGradient id="flourish-chroma" x1="0" y1="0" x2="180" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="rgba(196,224,255,0.65)" />
          <stop offset="50%" stopColor="rgba(255,255,255,0.92)" />
          <stop offset="100%" stopColor="rgba(255,232,204,0.45)" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Ultra-lightweight static optical guilloché security/cryptographic hairline SVG for Wallet obsidian card */
export function GuillochePattern() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 420 180"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.14]"
    >
      <g fill="none" stroke="rgba(218,234,255,0.85)" strokeWidth="0.6">
        <ellipse cx="340" cy="40" rx="140" ry="70" transform="rotate(-14 340 40)" />
        <ellipse cx="340" cy="40" rx="116" ry="56" transform="rotate(-8 340 40)" />
        <ellipse cx="340" cy="40" rx="92" ry="42" transform="rotate(-2 340 40)" />
        <ellipse cx="340" cy="40" rx="68" ry="28" transform="rotate(6 340 40)" />
        <ellipse cx="340" cy="40" rx="44" ry="16" transform="rotate(14 340 40)" />
        <path d="M-20 155 Q 110 92 220 142 T 460 112" stroke="rgba(255,236,214,0.7)" />
        <path d="M-20 165 Q 110 102 220 152 T 460 122" stroke="rgba(218,234,255,0.55)" />
        <path d="M-20 175 Q 110 112 220 162 T 460 132" stroke="rgba(255,255,255,0.4)" />
      </g>
    </svg>
  );
}

/** Crisp cinema viewfinder corner L-brackets (zero animation cost, expands smoothly via transform on group-hover) */
export function ViewfinderCorners({ subtle = false }: { subtle?: boolean }) {
  const color = subtle ? 'border-white/30' : 'border-white/55';
  const base =
    'pointer-events-none absolute h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]';
  return (
    <>
      <span
        aria-hidden="true"
        className={`${base} left-2.5 top-2.5 border-l border-t ${color} group-hover:-translate-x-0.5 group-hover:-translate-y-0.5`}
      />
      <span
        aria-hidden="true"
        className={`${base} right-2.5 top-2.5 border-r border-t ${color} group-hover:translate-x-0.5 group-hover:-translate-y-0.5`}
      />
      <span
        aria-hidden="true"
        className={`${base} bottom-2.5 left-2.5 border-b border-l ${color} group-hover:-translate-x-0.5 group-hover:translate-y-0.5`}
      />
      <span
        aria-hidden="true"
        className={`${base} bottom-2.5 right-2.5 border-b border-r ${color} group-hover:translate-x-0.5 group-hover:translate-y-0.5`}
      />
    </>
  );
}

/** Kinetic GPU-only editorial ticker ribbon showcasing real studio specs (pauses on hover, zero layout thrash) */
const TICKER_ITEMS = [
  'Pure OLED Studio',
  'Up to 1080p Cinema',
  'Pay Per Generation',
  'bKash · Nagad · Rocket',
  'Dynamic Schema Controls',
  'Instant BDT Quotes',
  'Auto-Tracked Queue',
  'Zero Monthly Lock-in',
];

export function KineticRibbon() {
  const track = [...TICKER_ITEMS, ...TICKER_ITEMS];
  return (
    <div
      aria-hidden="true"
      className="kinetic-ribbon-wrap relative overflow-hidden border-y border-white/[0.07] py-3"
    >
      <div className="kinetic-ribbon-track flex w-max items-center gap-8 whitespace-nowrap">
        {track.map((label, idx) => (
          <span
            key={`${label}-${idx}`}
            className="inline-flex items-center gap-8 text-[12px] tracking-[0.06em] uppercase text-zinc-400"
          >
            <span className={idx % 2 === 1 ? 'font-calligraphy text-[15px] normal-case tracking-[0.01em] italic text-white/85' : 'font-medium'}>
              {label}
            </span>
            <span className="h-1 w-1 rounded-full bg-white/30" />
          </span>
        ))}
      </div>
    </div>
  );
}
