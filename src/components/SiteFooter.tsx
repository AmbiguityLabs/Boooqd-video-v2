import React from 'react';
import { BrandLogo } from './BrandLogo';
import type { AppRoute } from './ShellChrome';

/** Minimal Home-only footer: brand, one-line description, and each destination once */
export function SiteFooter({
  onNavigate,
}: {
  onNavigate: (route: AppRoute) => void;
}) {
  return (
    <footer className="border-t border-[var(--line)] bg-[var(--bg)] pb-[calc(108px+env(safe-area-inset-bottom))] pt-8 text-[13px] md:pb-10">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <BrandLogo className="h-5 w-5" />
            <span className="text-[15px] font-bold tracking-[-0.02em] text-[var(--ink)]">
              boooqd
            </span>
          </div>
          <p className="max-w-xs text-[13px] text-[var(--muted)]">
            Pay-per-generation AI video and image studio in BDT.
          </p>
        </div>

        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <button
            type="button"
            onClick={() => onNavigate('video')}
            className="inline-flex h-11 items-center text-[13.5px] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            Video
          </button>
          <button
            type="button"
            onClick={() => onNavigate('image')}
            className="inline-flex h-11 items-center text-[13.5px] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            Image
          </button>
          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="inline-flex h-11 items-center text-[13.5px] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            Library
          </button>
          <button
            type="button"
            onClick={() => onNavigate('wallet')}
            className="inline-flex h-11 items-center text-[13.5px] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            Wallet
          </button>
        </nav>
      </div>
    </footer>
  );
}
