import React from 'react';
import { BrandLogo } from './BrandLogo';
import type { AppRoute } from './ShellChrome';

/** Minimal Home-only footer: one-line brand sentence; nav links desktop-only with 44px hit target (C4) */
export function SiteFooter({
  onNavigate,
}: {
  onNavigate: (route: AppRoute) => void;
}) {
  return (
    <footer className="relative z-10 border-t border-[var(--line)] bg-black/70 backdrop-blur-md pb-[calc(104px+env(safe-area-inset-bottom))] pt-8 md:pb-10">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <BrandLogo className="h-5 w-5 shrink-0" />
          <span className="text-[14px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
            boooqd
          </span>
          <span className="text-[14px] text-[var(--muted)]">
            Pay-per-generation AI video and image studio in taka.
          </span>
        </div>

        <nav
          aria-label="Footer navigation"
          className="hidden items-center gap-x-6 md:flex"
        >
          {(
            [
              { id: 'video', label: 'Video' },
              { id: 'image', label: 'Image' },
              { id: 'library', label: 'Library' },
              { id: 'wallet', label: 'Wallet' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className="inline-flex min-h-[44px] items-center px-1 text-[14px] text-[var(--muted)] transition-colors hover:text-[var(--ink)] cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>
    </footer>
  );
}
