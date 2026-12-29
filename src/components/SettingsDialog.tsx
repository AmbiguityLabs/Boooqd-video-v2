import React, { useEffect, useState } from 'react';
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
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);

  useEffect(() => {
    if (!open) setConfirmingSignOut(false);
  }, [open]);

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

  return (
    <StudioDialog
      open={open}
      title="Settings"
      subtitle="Account and mobile dock"
      badge={<SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={1.75} />}
      onClose={onClose}
    >
      <div className="mx-auto max-w-[640px] space-y-8">
        {/* 1. Account (email, balance) */}
        <section className="space-y-3 rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-5">
          <h3 className="text-[14px] font-semibold text-[var(--ink)]">Account</h3>
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--line-strong)] bg-[var(--surface-elevated)] text-[14px] font-semibold text-[var(--ink)]">
              {userEmail ? (
                userEmail.slice(0, 1).toUpperCase()
              ) : (
                <User className="h-[18px] w-[18px] text-[var(--muted)]" strokeWidth={1.5} aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14.5px] font-medium text-[var(--ink)]">
                {userEmail || 'Not signed in'}
              </p>
              <p className="font-mono text-[13px] text-[var(--muted)] tabular-nums">
                {userEmail ? balanceLabel || 'Balance unavailable' : 'Sign in to sync your wallet and library'}
              </p>
            </div>
          </div>

          {!userEmail && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignIn();
              }}
              className="studio-btn-primary mt-1 h-11 w-full px-5 text-[14px] cursor-pointer"
            >
              Sign in
            </button>
          )}
        </section>

        {/* 2. Mobile dock (add, remove, reorder, min 2, max 5, Reset) */}
        <section className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-semibold text-[var(--ink)]">Mobile dock</h3>
              <p className="mt-1 text-[13px] text-[var(--muted)]">
                Choose {MIN_BOTTOM_NAV_ITEMS}–{MAX_BOTTOM_NAV_ITEMS} items ({bottomNavItems.length} selected).
              </p>
            </div>
            {!isDefault && (
              <button
                type="button"
                onClick={() => onChangeBottomNav(DEFAULT_BOTTOM_NAV)}
                className="studio-btn-secondary inline-flex h-11 shrink-0 items-center gap-1.5 px-4 text-[13.5px] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {/* Neutral dock preview (no sky/amber glow) */}
          <div className="flex justify-center rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--bg)] px-4 py-5">
            <div className="flex h-14 w-full max-w-[380px] items-center rounded-full border border-[var(--line-strong)] bg-[var(--surface-elevated)] p-1">
              {bottomNavItems.map((id, idx) => {
                const def = NAV_ITEM_MAP[id];
                const Icon = def.icon;
                const active = idx === 0;
                return (
                  <div
                    key={id}
                    className={`flex h-full flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] ${
                      active
                        ? 'bg-[var(--surface)] font-semibold text-[var(--ink)]'
                        : 'font-medium text-[var(--muted)]'
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2 : 1.5} />
                    <span className="leading-none">{def.shortLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-[var(--line)] overflow-hidden rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)]">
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
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 sm:px-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] border ${
                        isPinned
                          ? 'border-[var(--line-strong)] bg-[var(--surface-elevated)] text-[var(--ink)]'
                          : 'border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--muted)]'
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px]" strokeWidth={1.5} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-medium text-[var(--ink)]">
                        {item.label}
                      </p>
                      <p className="truncate text-[12px] text-[var(--muted)]">
                        {isPinned ? `Slot ${pinnedIdx + 1}` : 'Hidden'}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {isPinned && (
                      <>
                        <button
                          type="button"
                          disabled={pinnedIdx === 0}
                          onClick={() => moveItem(item.id, -1)}
                          aria-label={`Move ${item.label} earlier`}
                          className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-[var(--line)] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={pinnedIdx === bottomNavItems.length - 1}
                          onClick={() => moveItem(item.id, 1)}
                          aria-label={`Move ${item.label} later`}
                          className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-[var(--line)] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      disabled={toggleDisabled}
                      onClick={() => toggleItem(item.id)}
                      aria-pressed={isPinned}
                      className={`h-11 min-w-[78px] rounded-[var(--radius-control)] border px-3.5 text-[13px] font-medium transition-colors disabled:opacity-40 cursor-pointer ${
                        isPinned
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[#0a0a0a]'
                          : 'border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)] hover:border-[var(--line-strong)]'
                      }`}
                    >
                      {isPinned ? 'Added' : 'Add'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 3. Sign out with inline confirmation */}
        {userEmail && (
          <section className="border-t border-[var(--line)] pt-5">
            {confirmingSignOut ? (
              <div className="space-y-3 rounded-[var(--radius-panel)] border border-[var(--danger)]/35 bg-[var(--danger-bg)] p-4">
                <p className="text-[14px] font-medium text-[var(--danger)]">
                  Sign out of {userEmail}?
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmingSignOut(false);
                      onClose();
                      onSignOut();
                    }}
                    className="h-11 rounded-[var(--radius-control)] bg-[var(--danger)] px-4 text-[13.5px] font-semibold text-white cursor-pointer"
                  >
                    Confirm sign out
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingSignOut(false)}
                    className="studio-btn-secondary h-11 px-4 text-[13.5px] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingSignOut(true)}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-[var(--line)] px-4 text-[14px] font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Sign out</span>
              </button>
            )}
          </section>
        )}
      </div>
    </StudioDialog>
  );
}
