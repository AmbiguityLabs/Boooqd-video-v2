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

  const inDockItems = bottomNavItems
    .map((id) => ALL_NAV_ITEMS.find((item) => item.id === id))
    .filter((item): item is (typeof ALL_NAV_ITEMS)[number] => Boolean(item));
  const notInDockItems = ALL_NAV_ITEMS.filter((item) => !bottomNavItems.includes(item.id));

  return (
    <StudioDialog
      open={open}
      title="Settings"
      badge={<SlidersHorizontal className="h-4 w-4" strokeWidth={1.6} />}
      onClose={onClose}
    >
      <div className="mx-auto max-w-[640px] space-y-6">
        {/* Account */}
        <section className="space-y-4 rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-5">
          <h3 className="text-[14px] font-semibold text-[var(--ink)]">Account</h3>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--line-strong)] bg-[var(--surface-elevated)] text-[14px] font-semibold text-[var(--ink)]">
              {userEmail ? (
                userEmail.slice(0, 1).toUpperCase()
              ) : (
                <User className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-medium text-[var(--ink)]">
                {userEmail || 'Not signed in'}
              </p>
              <p className="font-mono text-[12px] tabular-nums text-[var(--muted)]">
                {userEmail
                  ? balanceLabel || 'Balance unavailable'
                  : 'Sign in to sync your wallet and library'}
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
              className="studio-btn-primary h-[44px] w-full px-5 text-[14px] cursor-pointer"
            >
              Sign in
            </button>
          )}
        </section>

        {/* Mobile dock (hidden on desktop — B3, grouped in exact dock order — A6) */}
        <section className="space-y-4 md:hidden">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[16px] font-semibold text-[var(--ink)]">Mobile dock</h3>
              <p className="mt-1 text-[12px] text-[var(--muted)]">
                Keep {MIN_BOTTOM_NAV_ITEMS}–{MAX_BOTTOM_NAV_ITEMS} items in your dock.
              </p>
            </div>
            {!isDefault && (
              <button
                type="button"
                onClick={() => onChangeBottomNav(DEFAULT_BOTTOM_NAV)}
                className="studio-btn-secondary inline-flex h-[44px] shrink-0 items-center gap-1.5 px-3.5 text-[14px] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {/* Preview */}
          <div className="flex justify-center rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] px-4 py-4">
            <div className="flex h-14 w-full max-w-[380px] items-center rounded-full border border-[var(--line-strong)] bg-[var(--surface-elevated)] p-1">
              {bottomNavItems.map((id, idx) => {
                const def = NAV_ITEM_MAP[id];
                const Icon = def.icon;
                const active = idx === 0;
                return (
                  <div
                    key={id}
                    className={`flex h-full flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[12px] ${
                      active
                        ? 'bg-[var(--accent-soft)] font-semibold text-[var(--ink)] border border-[var(--accent-border)]'
                        : 'font-medium text-[var(--muted)]'
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={active ? 2 : 1.6} aria-hidden="true" />
                    <span className="leading-none">{def.shortLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* In dock (exact bottomNavItems order) */}
          <div className="space-y-2">
            <h4 className="text-[12px] font-medium text-[var(--muted)]">In dock</h4>
            <div className="divide-y divide-[var(--line)] overflow-hidden rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)]">
              {inDockItems.map((item, idx) => {
                const Icon = item.icon;
                const canRemove = bottomNavItems.length > MIN_BOTTOM_NAV_ITEMS;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-[var(--line-strong)] bg-[var(--surface-elevated)] text-[var(--ink)]">
                        <Icon className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                      </span>
                      <span className="text-[14px] font-medium leading-tight text-[var(--ink)]">
                        {item.label}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveItem(item.id, -1)}
                        aria-label={`Move ${item.label} up`}
                        className="studio-btn-secondary flex h-11 w-11 items-center justify-center cursor-pointer"
                      >
                        <ArrowUp className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === inDockItems.length - 1}
                        onClick={() => moveItem(item.id, 1)}
                        aria-label={`Move ${item.label} down`}
                        className="studio-btn-secondary flex h-11 w-11 items-center justify-center cursor-pointer"
                      >
                        <ArrowDown className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={!canRemove}
                        onClick={() => toggleItem(item.id)}
                        className="studio-btn-secondary h-11 min-w-[78px] px-3 text-[14px] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Not in dock */}
          {notInDockItems.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-[12px] font-medium text-[var(--muted)]">Not in dock</h4>
              <div className="divide-y divide-[var(--line)] overflow-hidden rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)]">
                {notInDockItems.map((item) => {
                  const Icon = item.icon;
                  const canAdd = bottomNavItems.length < MAX_BOTTOM_NAV_ITEMS;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--muted)]">
                          <Icon className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                        </span>
                        <span className="text-[14px] font-medium leading-tight text-[var(--ink-secondary)]">
                          {item.label}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={!canAdd}
                        onClick={() => toggleItem(item.id)}
                        className="studio-btn-secondary h-11 min-w-[78px] px-3 text-[14px] cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Sign out */}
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
                    className="h-11 rounded-[var(--radius-control)] bg-[var(--danger)] px-4 text-[14px] font-semibold text-[var(--accent-ink)] cursor-pointer"
                  >
                    Confirm sign out
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingSignOut(false)}
                    className="studio-btn-secondary h-11 px-4 text-[14px] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingSignOut(true)}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-[var(--line)] px-4 text-[14px] font-medium text-[var(--danger)] transition-colors hover:bg-[var(--danger-bg)] cursor-pointer"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                <span>Sign out</span>
              </button>
            )}
          </section>
        )}
      </div>
    </StudioDialog>
  );
}
