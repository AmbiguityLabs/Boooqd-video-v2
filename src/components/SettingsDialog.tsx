import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  LogOut,
  RotateCcw,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import {
  ALL_NAV_ITEMS,
  DEFAULT_BOTTOM_NAV,
  MAX_BOTTOM_NAV_ITEMS,
  MIN_BOTTOM_NAV_ITEMS,
  NAV_ITEM_MAP,
  type NavItemId,
} from '../lib/navConfig';
import { StudioDialog } from './ShellChrome';

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  bottomNavItems: NavItemId[];
  onChangeBottomNav: (next: NavItemId[]) => void;
  userEmail?: string | null;
  balanceLabel?: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function SettingsDialog({
  open,
  onClose,
  bottomNavItems,
  onChangeBottomNav,
  userEmail,
  balanceLabel,
  onSignIn,
  onSignOut,
}: SettingsDialogProps) {
  const toggleItem = (id: NavItemId) => {
    const exists = bottomNavItems.includes(id);
    if (exists) {
      if (bottomNavItems.length <= MIN_BOTTOM_NAV_ITEMS) return;
      onChangeBottomNav(bottomNavItems.filter((item) => item !== id));
    } else {
      if (bottomNavItems.length >= MAX_BOTTOM_NAV_ITEMS) return;
      onChangeBottomNav([...bottomNavItems, id]);
    }
  };

  const moveItem = (id: NavItemId, direction: -1 | 1) => {
    const idx = bottomNavItems.indexOf(id);
    if (idx < 0) return;
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= bottomNavItems.length) return;
    const copy = [...bottomNavItems];
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    onChangeBottomNav(copy);
  };

  const isDefault =
    bottomNavItems.length === DEFAULT_BOTTOM_NAV.length &&
    bottomNavItems.every((id, idx) => id === DEFAULT_BOTTOM_NAV[idx]);

  const unpinnedCount = ALL_NAV_ITEMS.length - bottomNavItems.length;

  return (
    <StudioDialog
      open={open}
      title="Settings"
      subtitle="Customize your floating glass dock and account"
      badge={<SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={1.9} />}
      onClose={onClose}
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left column: Bottom Navigation Dock Configurator */}
        <section className="space-y-4 lg:col-span-7">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h4 className="text-[16px] font-semibold text-white">
                Bottom bar shortcuts
              </h4>
              <p className="mt-1 text-[13px] text-[var(--muted)]">
                Pick {MIN_BOTTOM_NAV_ITEMS}–{MAX_BOTTOM_NAV_ITEMS} icons for the liquid glass dock. The other {unpinnedCount} appear in the top-right menu.
              </p>
            </div>
            {!isDefault && (
              <button
                type="button"
                onClick={() => onChangeBottomNav(DEFAULT_BOTTOM_NAV)}
                className="studio-btn-secondary inline-flex h-10 shrink-0 items-center gap-1.5 px-4 text-[13px] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {/* Toggle & Order list */}
          <div className="divide-y divide-white/[0.06] overflow-hidden rounded-[18px] border border-white/[0.08] bg-white/[0.02]">
            {ALL_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const pinnedIdx = bottomNavItems.indexOf(item.id);
              const isPinned = pinnedIdx >= 0;
              const canDisable = !isPinned || bottomNavItems.length > MIN_BOTTOM_NAV_ITEMS;
              const canEnable = isPinned || bottomNavItems.length < MAX_BOTTOM_NAV_ITEMS;
              const toggleDisabled = isPinned ? !canDisable : !canEnable;

              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                        isPinned
                          ? 'border-white/25 bg-white/10 text-white'
                          : 'border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--muted)]'
                      }`}
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.85} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-medium text-white">
                        {item.label}
                      </p>
                      <p className="truncate text-[12px] text-[var(--muted)]">
                        {isPinned ? `Pinned · Slot ${pinnedIdx + 1}` : 'In top-right menu'}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {isPinned && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={pinnedIdx === 0}
                          onClick={() => moveItem(item.id, -1)}
                          aria-label={`Move ${item.label} earlier`}
                          className="flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--muted)] hover:bg-white/10 hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={pinnedIdx === bottomNavItems.length - 1}
                          onClick={() => moveItem(item.id, 1)}
                          aria-label={`Move ${item.label} later`}
                          className="flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--muted)] hover:bg-white/10 hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={toggleDisabled}
                      onClick={() => toggleItem(item.id)}
                      aria-pressed={isPinned}
                      className={`h-9 min-w-[82px] rounded-[10px] border px-4 text-[12.5px] font-medium transition-colors disabled:opacity-40 cursor-pointer ${
                        isPinned
                          ? 'border-white bg-white text-black'
                          : 'border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:border-[var(--line-strong)]'
                      }`}
                    >
                      {isPinned ? 'Pinned' : 'Show'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right column: Live Dock Preview + Account */}
        <div className="space-y-6 lg:col-span-5">
          <section className="space-y-3">
            <h4 className="text-[14px] font-semibold text-white">Live preview</h4>
            <div className="relative flex justify-center overflow-hidden rounded-[20px] border border-white/[0.08] bg-[#040406] px-4 py-14 sm:py-16">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-8 top-1/2 h-20 w-56 -translate-y-1/2 rounded-full bg-sky-300/20 blur-2xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-8 top-1/2 h-20 w-56 -translate-y-1/2 rounded-full bg-amber-100/15 blur-2xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-10 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-gradient-to-r from-sky-200/10 via-white/65 to-amber-100/20"
              />
              <div className="liquid-dock-shell flex h-[64px] w-full max-w-[400px] items-center p-1.5">
                <div aria-hidden="true" className="liquid-dock-backdrop">
                  <span className="liquid-dock-refract" />
                  <span className="liquid-dock-rim" />
                  <span className="liquid-dock-sheen" />
                  <span className="liquid-dock-caustic" />
                </div>
                {bottomNavItems.map((id, idx) => {
                  const def = NAV_ITEM_MAP[id];
                  const Icon = def.icon;
                  const active = idx === 0;
                  return (
                    <div
                      key={id}
                      className={`relative z-10 flex h-full flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[10.5px] ${
                        active
                          ? 'font-semibold text-white [filter:drop-shadow(0_0_8px_rgba(218,234,255,0.22))]'
                          : 'font-medium text-slate-200/54'
                      }`}
                    >
                      <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.25 : 1.75} />
                      <span className="leading-none">{def.shortLabel}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="space-y-4 rounded-[20px] border border-white/[0.08] bg-white/[0.025] p-5 sm:p-6">
            <h4 className="text-[14px] font-semibold text-white">Account</h4>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.07] text-sm font-semibold text-white">
                  {userEmail ? userEmail.slice(0, 1).toUpperCase() : <User className="h-4.5 w-4.5 text-zinc-300" />}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-white">
                    {userEmail || 'Guest session'}
                  </p>
                  <p className="text-[12.5px] text-zinc-400 tabular-nums">
                    {userEmail ? balanceLabel || 'Signed in' : 'Sign in to sync wallet and history'}
                  </p>
                </div>
              </div>
            </div>
            {userEmail ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignOut();
                }}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[11px] border border-white/[0.12] px-4 text-[13.5px] font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignIn();
                }}
                className="studio-btn-primary chroma-sweep h-11 w-full px-5 text-[14px] cursor-pointer"
              >
                Sign in
              </button>
            )}
          </section>
        </div>
      </div>
    </StudioDialog>
  );
}
