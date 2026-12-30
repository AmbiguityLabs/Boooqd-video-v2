import React from 'react';
import {
  DEFAULT_DOCK_PREFS,
  NAV_ITEM_MAP,
  resolveNavIconName,
  type BottomDockPrefs,
} from '../lib/navConfig';
import { BrandLogo } from './BrandLogo';
import { GoogleIcon } from './GoogleIcon';
import { useI18n } from '../lib/i18n';
import type { AppRoute } from './ShellChrome';

/** Minimal Home-only footer: one-line brand sentence; icon-only nav links on desktop */
export function SiteFooter({
  dockPrefs = DEFAULT_DOCK_PREFS,
  onNavigate,
}: {
  dockPrefs?: BottomDockPrefs;
  onNavigate: (route: AppRoute) => void;
}) {
  const { t } = useI18n();
  return (
    <footer className="liquid-glass-surface-subtle relative z-10 border-t border-dotted border-white/12 pb-[calc(104px+env(safe-area-inset-bottom))] pt-8 md:pb-10">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <BrandLogo className="h-5 w-5 shrink-0" />
          <span className="text-[14px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
            boooqd
          </span>
          <span className="text-[14px] text-[var(--muted)]">
            {t('footer.tagline')}
          </span>
        </div>

        <nav
          aria-label="Footer navigation"
          className="hidden items-center gap-2 md:flex"
        >
          {(['video', 'image', 'library', 'pricing', 'wallet'] as const).map((id) => {
            const def = NAV_ITEM_MAP[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                aria-label={def.label}
                title={def.label}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border-0 bg-transparent text-[var(--muted)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ink)] cursor-pointer"
              >
                <GoogleIcon name={resolveNavIconName(id, dockPrefs)} size={20} />
              </button>
            );
          })}
        </nav>
      </div>
    </footer>
  );
}
