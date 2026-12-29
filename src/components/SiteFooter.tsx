import React from 'react';
import { NAV_ITEM_MAP } from '../lib/navConfig';
import { BrandLogo } from './BrandLogo';
import type { AppRoute } from './ShellChrome';

/** Minimal Home-only footer: one-line brand sentence; icon-only nav links on desktop */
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
          className="hidden items-center gap-2 md:flex"
        >
          {(['video', 'image', 'library', 'pricing', 'wallet'] as const).map((id) => {
            const def = NAV_ITEM_MAP[id];
            const Icon = def.icon;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                aria-label={def.label}
                title={def.label}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] bg-white/[0.03] text-[var(--muted)] transition-colors hover:border-[var(--line-strong)] hover:bg-white/[0.08] hover:text-[var(--ink)] cursor-pointer"
              >
                <Icon className="h-[17px] w-[17px]" strokeWidth={1.7} aria-hidden="true" />
              </button>
            );
          })}
        </nav>
      </div>
    </footer>
  );
}
