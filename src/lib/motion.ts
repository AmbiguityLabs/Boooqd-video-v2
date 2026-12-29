import { useEffect, useRef, useState } from 'react';

/** Lightweight reduced-motion detector */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Zero-overhead one-shot IntersectionObserver reveal hook.
 * Unobserves immediately once revealed so Android/iOS keep minimal active observers.
 */
export function useScrollReveal<T extends HTMLElement = HTMLDivElement>(
  options?: { threshold?: number; rootMargin?: string },
) {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return prefersReducedMotion() || !('IntersectionObserver' in window);
  });

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      {
        threshold: options?.threshold ?? 0.12,
        rootMargin: options?.rootMargin ?? '0px 0px -36px 0px',
      },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible, options?.threshold, options?.rootMargin]);

  return { ref, visible };
}

/**
 * Single-pass GPU-friendly cubic ease-out numeral counter.
 * Runs via requestAnimationFrame and halts cleanly on completion (zero idle CPU).
 */
export function useCountUp(target: number, active: boolean, durationMs = 680): number {
  const [value, setValue] = useState<number>(() => (prefersReducedMotion() ? target : 0));

  useEffect(() => {
    if (!active) return;
    if (prefersReducedMotion() || target === 0) {
      setValue(target);
      return;
    }

    let rafId = 0;
    let startTime = 0;
    const startVal = 0;

    const step = (now: number) => {
      if (!startTime) startTime = now;
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Smooth quintic ease-out for luxury deceleration
      const eased = 1 - Math.pow(1 - t, 4);
      const next = Math.round(startVal + (target - startVal) * eased);
      setValue(next);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, active, durationMs]);

  return value;
}
