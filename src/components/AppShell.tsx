import React from 'react';
import { formatCreditNumber } from '../lib/api';
import type { StudioRoute, WalletData } from '../types/studio';
import {
  IconApertureFrame,
  IconArchiveVault,
  IconBrandMark,
  IconCinemaFrame,
  IconCompassGrid,
  IconCreditSlab,
  IconUserSquare,
} from './StudioIcons';

interface AppShellProps {
  route: StudioRoute;
  onNavigate: (route: StudioRoute) => void;
  userEmail: string | null;
  wallet: WalletData | null;
  creditsPerBdt: number | null;
  onOpenAuth: () => void;
  onOpenTopUp: () => void;
  children: React.ReactNode;
}

const RAIL_NAV: { id: StudioRoute; label: string; icon: React.ReactNode }[] = [
  { id: 'explore', label: 'Explore', icon: <IconCompassGrid size={18} /> },
  { id: 'video', label: 'Video', icon: <IconCinemaFrame size={18} /> },
  { id: 'image', label: 'Image', icon: <IconApertureFrame size={18} /> },
  { id: 'history', label: 'Assets', icon: <IconArchiveVault size={18} /> },
  { id: 'wallet', label: 'Credits', icon: <IconCreditSlab size={18} /> },
];

const ROUTE_TITLES: Record<StudioRoute, string> = {
  landing: 'Studio Overview',
  explore: 'Explore Index',
  video: 'Video Studio',
  image: 'Image Studio',
  history: 'Asset Archive',
  wallet: 'Credits & Account',
  checkout: 'Credit Checkout',
};

export function AppShell({
  route,
  onNavigate,
  userEmail,
  wallet,
  creditsPerBdt,
  onOpenAuth,
  onOpenTopUp,
  children,
}: AppShellProps) {
  const effectiveCreditsPerBdt = wallet?.credits_per_bdt ?? creditsPerBdt;
  const formattedBalance = wallet
    ? formatCreditNumber(wallet.balance, effectiveCreditsPerBdt, 'balance')
    : null;
  const initial = userEmail ? userEmail.charAt(0).toUpperCase() : null;

  return (
    <div className="min-h-dvh flex bg-[var(--bg)] text-[var(--text)] overflow-x-hidden">
      {/* Desktop Left Vertical Icon Rail — 68px architectural navigation dock */}
      <aside
        className="hidden md:flex md:w-[68px] md:shrink-0 flex-col items-center justify-between py-3 bg-[var(--rail)] border-r border-[var(--border)] sticky top-0 h-dvh z-40"
        aria-label="Primary navigation"
      >
        <div className="flex flex-col items-center gap-5 w-full">
          {/* Brand Monogram */}
          <button
            type="button"
            onClick={() => onNavigate(userEmail ? 'explore' : 'landing')}
            aria-label="boooqd home"
            className="w-10 h-10 rounded-[4px] flex items-center justify-center text-white hover:text-[var(--accent)] studio-transition cursor-pointer"
          >
            <IconBrandMark size={24} />
          </button>

          {/* Stacked Icon-over-Label Navigation */}
          <nav className="flex flex-col items-center gap-1.5 w-full px-1.5">
            {RAIL_NAV.map((item) => {
              const active =
                route === item.id ||
                (item.id === 'explore' && route === 'landing') ||
                (item.id === 'wallet' && route === 'checkout');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative w-full py-2.5 flex flex-col items-center justify-center gap-1 rounded-[4px] studio-transition cursor-pointer ${
                    active
                      ? 'bg-[var(--surface-2)] text-[var(--accent)] border border-[var(--accent)]/40'
                      : 'text-[var(--muted)] hover:text-white hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  {active ? (
                    <span
                      className="absolute left-0 top-2 bottom-2 w-[2px] bg-[var(--accent)]"
                      aria-hidden="true"
                    />
                  ) : null}
                  {item.icon}
                  <span className="text-[10px] font-semibold tracking-tight leading-none">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Account / Auth trigger on rail */}
        <div className="flex flex-col items-center gap-2 w-full px-1.5">
          {userEmail ? (
            <button
              type="button"
              onClick={() => onNavigate('wallet')}
              aria-label="Open account"
              className="w-10 h-10 rounded-[4px] bg-[var(--surface-2)] border border-[var(--border-strong)] hover:border-[var(--accent)] text-[13px] font-bold font-display text-white inline-flex items-center justify-center studio-transition cursor-pointer"
            >
              {initial || <IconUserSquare size={17} />}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              aria-label="Sign in"
              className="w-10 h-10 rounded-[4px] bg-[var(--surface-2)] border border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-[var(--muted)] inline-flex items-center justify-center studio-transition cursor-pointer"
            >
              <IconUserSquare size={18} />
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area with Slim Contextual Header */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-[48px] bg-[var(--bg)]/95 backdrop-blur-md border-b border-[var(--border)] px-4 md:px-6 flex items-center justify-between gap-4 shrink-0">
          {/* Left: Wordmark (mobile) + Architectural Route Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate(userEmail ? 'explore' : 'landing')}
              className="flex items-center gap-2 text-[15px] font-bold font-display tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="md:hidden text-white inline-flex items-center">
                <IconBrandMark size={20} />
              </span>
              <span>boooqd</span>
            </button>
            <span className="text-[var(--subtle)] text-[13px] select-none" aria-hidden="true">
              /
            </span>
            <span className="text-[13px] font-medium text-[var(--muted)] truncate whitespace-nowrap">
              {ROUTE_TITLES[route]}
            </span>
          </div>

          {/* Right: Single compact action cluster */}
          <div className="flex items-center gap-2 shrink-0">
            {userEmail ? (
              <button
                type="button"
                onClick={onOpenTopUp}
                className="inline-flex items-center gap-2 h-8 px-3 rounded-[4px] bg-[var(--surface-2)] border border-[var(--border)] hover:border-[var(--accent)] text-[12px] font-semibold text-white tabular-nums whitespace-nowrap shrink-0 studio-transition cursor-pointer"
              >
                <IconCreditSlab size={14} className="text-[var(--accent)]" />
                <span>{formattedBalance !== null ? `${formattedBalance} cr` : 'Top up'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-2 h-8 px-3.5 rounded-[4px] bg-[var(--cta-bg)] hover:bg-[var(--accent)] text-[#0C0D10] text-[12px] font-bold whitespace-nowrap shrink-0 studio-transition cursor-pointer"
              >
                <span>Sign in</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">{children}</main>
      </div>

      {/* Mobile Floating Detached Navigation Dock */}
      <nav
        className="md:hidden fixed bottom-2.5 left-2.5 right-2.5 z-40 h-14 bg-[#0F1116]/95 backdrop-blur-xl border border-[var(--border-strong)] rounded-[6px] studio-shadow grid grid-cols-5 px-1"
        aria-label="Mobile navigation"
      >
        {RAIL_NAV.map((tab) => {
          const active =
            route === tab.id ||
            (tab.id === 'explore' && route === 'landing') ||
            (tab.id === 'wallet' && route === 'checkout');
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold rounded-[4px] my-1 studio-transition cursor-pointer ${
                active
                  ? 'bg-[var(--surface-2)] text-[var(--accent)]'
                  : 'text-[var(--muted)] hover:text-white'
              }`}
              aria-current={active ? 'page' : undefined}
            >
              {tab.icon}
              <span className="truncate leading-none">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
