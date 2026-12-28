import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

export type PaletteId = 'teal' | 'cobalt' | 'indigo' | 'plum' | 'crimson' | 'amber' | 'rose' | 'emerald';

export const PALETTE_OPTIONS: { id: PaletteId; label: string; swatch: string }[] = [
  { id: 'teal', label: 'Sage', swatch: '#3CB3A3' },
  { id: 'cobalt', label: 'Cobalt', swatch: '#38BDF8' },
  { id: 'indigo', label: 'Indigo', swatch: '#748FFC' },
  { id: 'plum', label: 'Plum', swatch: '#C084FC' },
  { id: 'crimson', label: 'Crimson', swatch: '#FB7185' },
  { id: 'amber', label: 'Amber', swatch: '#FBBF24' },
  { id: 'rose', label: 'Rose', swatch: '#F472B6' },
  { id: 'emerald', label: 'Emerald', swatch: '#4ADE80' },
];

interface ThemeContextValue {
  isDark: boolean;
  palette: PaletteId;
  toggleTheme: (origin?: { x: number; y: number }) => void;
  setPalette: (next: PaletteId) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  isDark: true,
  palette: 'teal',
  toggleTheme: () => {},
  setPalette: () => {},
});

function applyDom(isDark: boolean, palette: PaletteId) {
  const root = document.documentElement;
  root.classList.toggle('dark', isDark);
  root.setAttribute('data-palette', palette);
  const meta = document.querySelector('meta[name="theme-color"]:not([media])');
  if (meta) meta.setAttribute('content', isDark ? '#000000' : '#FFFFFF');
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('boooqd_theme');
      if (saved === 'light') return false;
      if (saved === 'dark') return true;
    } catch {}
    return true;
  });

  const [palette, setPaletteState] = useState<PaletteId>(() => {
    try {
      const saved = localStorage.getItem('boooqd_palette') as PaletteId | null;
      if (saved && PALETTE_OPTIONS.some((p) => p.id === saved)) return saved;
    } catch {}
    return 'teal';
  });

  const [toast, setToast] = useState<{ id: number; message: string; isDark: boolean } | null>(null);
  const [wave, setWave] = useState<{ id: number; x: number; y: number; radius: number; isDark: boolean } | null>(null);
  const seqRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const waveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    applyDom(isDark, palette);
  }, [isDark, palette]);

  const setPalette = useCallback((next: PaletteId) => {
    setPaletteState(next);
    try {
      localStorage.setItem('boooqd_palette', next);
    } catch {}
  }, []);

  const toggleTheme = useCallback(
    (origin?: { x: number; y: number }) => {
      const nextIsDark = !isDark;
      try {
        localStorage.setItem('boooqd_theme', nextIsDark ? 'dark' : 'light');
      } catch {}

      const x = origin?.x ?? window.innerWidth - 64;
      const y = origin?.y ?? 32;
      const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      const docVT = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> };
      };

      if (!reduced && typeof docVT.startViewTransition === 'function') {
        const transition = docVT.startViewTransition(() => {
          flushSync(() => setIsDark(nextIsDark));
          applyDom(nextIsDark, palette);
        });
        transition.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${radius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 460,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)',
              },
            );
          })
          .catch(() => {});
      } else if (!reduced) {
        const id = ++seqRef.current;
        setWave({ id, x, y, radius, isDark: nextIsDark });
        setIsDark(nextIsDark);
        if (waveTimerRef.current) window.clearTimeout(waveTimerRef.current);
        waveTimerRef.current = window.setTimeout(() => setWave(null), 480);
      } else {
        setIsDark(nextIsDark);
      }

      const id = ++seqRef.current;
      setToast({
        id,
        isDark: nextIsDark,
        message: nextIsDark ? 'Black looks majestic.' : 'White looks beautiful.',
      });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
    },
    [isDark, palette],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({ isDark, palette, toggleTheme, setPalette }),
    [isDark, palette, toggleTheme, setPalette],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
      {wave && (
        <div
          key={wave.id}
          aria-hidden="true"
          style={{
            left: wave.x,
            top: wave.y,
            width: wave.radius * 2,
            height: wave.radius * 2,
          }}
          className={`fixed z-[9998] pointer-events-none rounded-full animate-theme-wave-fallback ${
            wave.isDark ? 'bg-black' : 'bg-white'
          }`}
        />
      )}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-[95] pointer-events-none px-4"
        >
          <div
            className={`animate-toast-in px-4 py-2 rounded-full text-xs sm:text-[13px] font-semibold border shadow-elevated ${
              toast.isDark
                ? 'bg-[#09090B] text-white border-white/15'
                : 'bg-white text-[#09090B] border-black/10'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
