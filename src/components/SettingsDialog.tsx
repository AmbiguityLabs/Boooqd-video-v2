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
  DEFAULT_DOCK_PREFS,
  DOCK_ACCENT_HEX,
  DOCK_ICON_SIZE_PX,
  MAX_BOTTOM_NAV_ITEMS,
  MIN_BOTTOM_NAV_ITEMS,
  NAV_ITEM_MAP,
  resolveNavIconName,
  type BottomDockPrefs,
  type DockAccentColor,
  type DockIconSize,
  type DockIndicatorStyle,
  type DockLayoutStyle,
  type DockSurfaceStyle,
  type NavItemId,
} from '../lib/navConfig';
import { GoogleIcon } from './GoogleIcon';
import { StudioDialog } from './ShellChrome';

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  bottomNavItems: NavItemId[];
  onChangeBottomNav: (next: NavItemId[]) => void;
  dockPrefs: BottomDockPrefs;
  onChangeDockPrefs: (next: BottomDockPrefs) => void;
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
  dockPrefs,
  onChangeDockPrefs,
  userEmail,
  balanceLabel,
  onSignIn,
  onSignOut,
}: SettingsDialogProps) {
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [editingIconId, setEditingIconId] = useState<NavItemId | null>(null);

  useEffect(() => {
    if (!open) {
      setConfirmingSignOut(false);
      setEditingIconId(null);
    }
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

  const updatePref = <K extends keyof BottomDockPrefs>(key: K, value: BottomDockPrefs[K]) => {
    onChangeDockPrefs({ ...dockPrefs, [key]: value });
  };

  const setIconOverride = (id: NavItemId, iconName: string) => {
    const nextOverrides = { ...dockPrefs.iconOverrides };
    if (iconName === NAV_ITEM_MAP[id].materialIcon) {
      delete nextOverrides[id];
    } else {
      nextOverrides[id] = iconName;
    }
    updatePref('iconOverrides', nextOverrides);
  };

  const isItemsDefault =
    bottomNavItems.length === DEFAULT_BOTTOM_NAV.length &&
    bottomNavItems.every((id, idx) => id === DEFAULT_BOTTOM_NAV[idx]);

  const isPrefsDefault =
    dockPrefs.surface === DEFAULT_DOCK_PREFS.surface &&
    dockPrefs.layout === DEFAULT_DOCK_PREFS.layout &&
    dockPrefs.indicator === DEFAULT_DOCK_PREFS.indicator &&
    dockPrefs.iconSize === DEFAULT_DOCK_PREFS.iconSize &&
    dockPrefs.accent === DEFAULT_DOCK_PREFS.accent &&
    dockPrefs.showLabels === DEFAULT_DOCK_PREFS.showLabels &&
    Object.keys(dockPrefs.iconOverrides).length === 0;

  const isAllDefault = isItemsDefault && isPrefsDefault;

  const inDockItems = bottomNavItems
    .map((id) => ALL_NAV_ITEMS.find((item) => item.id === id))
    .filter((item): item is (typeof ALL_NAV_ITEMS)[number] => Boolean(item));
  const notInDockItems = ALL_NAV_ITEMS.filter((item) => !bottomNavItems.includes(item.id));

  const accentPalette = DOCK_ACCENT_HEX[dockPrefs.accent];
  const previewIconPx = DOCK_ICON_SIZE_PX[dockPrefs.iconSize];
  const previewSurfaceClass =
    dockPrefs.surface === 'clear'
      ? 'liquid-dock-shell dock-surface-clear'
      : dockPrefs.surface === 'solid'
        ? 'liquid-dock-shell dock-surface-solid'
        : dockPrefs.surface === 'borderless'
          ? 'liquid-dock-shell dock-surface-borderless'
          : 'liquid-dock-shell';
  const previewWidthClass =
    dockPrefs.layout === 'compact'
      ? 'max-w-[260px]'
      : dockPrefs.layout === 'full'
        ? 'max-w-full !rounded-none !border-x-0'
        : 'max-w-[332px]';

  return (
    <StudioDialog
      open={open}
      title="Settings"
      subtitle="Account & fully customizable bottom navigation"
      badge={<SlidersHorizontal className="h-4 w-4" strokeWidth={1.6} />}
      onClose={onClose}
    >
      <div className="mx-auto max-w-[680px] space-y-7">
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

        {/* Full Bottom Navigation Customizer */}
        <section className="space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[16px] font-bold tracking-[-0.015em] text-[var(--ink)]">
                Bottom navigation
              </h3>
              <p className="mt-1 text-[12.5px] text-[var(--muted)]">
                Pin {MIN_BOTTOM_NAV_ITEMS}–{MAX_BOTTOM_NAV_ITEMS} shortcuts, swap Google icons, and style your dock. Long-press the dock anytime to open this.
              </p>
            </div>
            {!isAllDefault && (
              <button
                type="button"
                onClick={() => {
                  onChangeBottomNav(DEFAULT_BOTTOM_NAV);
                  onChangeDockPrefs(DEFAULT_DOCK_PREFS);
                  setEditingIconId(null);
                }}
                className="studio-btn-secondary inline-flex h-[40px] shrink-0 items-center gap-1.5 px-3 text-[13px] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {/* Live Interactive Preview */}
          <div className="flex flex-col items-center gap-2 rounded-[var(--radius-panel)] border border-[var(--line)] bg-[radial-gradient(ellipse_at_bottom,rgba(215,255,0,0.06),#0A0A0B_70%)] px-3 py-6">
            <div
              className={`${previewSurfaceClass} ${previewWidthClass} flex w-full items-center p-1.5 transition-all duration-200 ${
                dockPrefs.showLabels ? 'h-[62px]' : 'h-[54px]'
              }`}
            >
              {bottomNavItems.map((id, idx) => {
                const def = NAV_ITEM_MAP[id];
                const active = idx === 0;
                return (
                  <div
                    key={id}
                    aria-label={def.label}
                    style={
                      active && dockPrefs.indicator === 'pill'
                        ? {
                            background: `linear-gradient(180deg, ${accentPalette.soft} 0%, transparent 120%)`,
                            border: `1px solid ${accentPalette.border}`,
                            color: accentPalette.fg,
                          }
                        : active
                          ? { color: accentPalette.fg }
                          : undefined
                    }
                    className={`relative flex h-full flex-1 flex-col items-center justify-center gap-0.5 rounded-full transition-all duration-150 ${
                      active ? '' : 'text-[var(--muted)]'
                    }`}
                  >
                    <GoogleIcon
                      name={resolveNavIconName(id, dockPrefs)}
                      filled={active}
                      size={previewIconPx}
                      weight={active ? 500 : 380}
                    />
                    {dockPrefs.showLabels && (
                      <span className="max-w-[54px] truncate text-[9.5px] font-medium leading-none">
                        {def.shortLabel}
                      </span>
                    )}
                    {active && dockPrefs.indicator === 'dot' && (
                      <span
                        className="absolute bottom-0.5 h-1.5 w-1.5 rounded-full"
                        style={{
                          backgroundColor: accentPalette.fg,
                          boxShadow: `0 0 8px ${accentPalette.glow}`,
                        }}
                      />
                    )}
                    {active && dockPrefs.indicator === 'bar' && (
                      <span
                        className="absolute bottom-0 h-[3px] w-6 rounded-full"
                        style={{
                          backgroundColor: accentPalette.fg,
                          boxShadow: `0 0 10px ${accentPalette.glow}`,
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Live preview
            </span>
          </div>

          {/* Style Controls */}
          <div className="space-y-4 rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
            {/* Surface */}
            <div className="space-y-2">
              <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
                Surface style
              </p>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {(
                  [
                    { id: 'frosted', label: 'Frosted' },
                    { id: 'clear', label: 'Clear' },
                    { id: 'solid', label: 'Solid' },
                    { id: 'borderless', label: 'Borderless' },
                  ] as { id: DockSurfaceStyle; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-selected={dockPrefs.surface === opt.id}
                    onClick={() => updatePref('surface', opt.id)}
                    className="studio-chip h-10 justify-center text-[12.5px] cursor-pointer"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Layout & Indicator */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
                  Shape
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'floating', label: 'Floating' },
                      { id: 'compact', label: 'Compact' },
                      { id: 'full', label: 'Full' },
                    ] as { id: DockLayoutStyle; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-selected={dockPrefs.layout === opt.id}
                      onClick={() => updatePref('layout', opt.id)}
                      className="studio-chip h-10 justify-center px-2 text-[12.5px] cursor-pointer"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
                  Active style
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'pill', label: 'Pill' },
                      { id: 'dot', label: 'Dot' },
                      { id: 'bar', label: 'Bar' },
                      { id: 'none', label: 'Glow' },
                    ] as { id: DockIndicatorStyle; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-selected={dockPrefs.indicator === opt.id}
                      onClick={() => updatePref('indicator', opt.id)}
                      className="studio-chip h-10 justify-center px-1.5 text-[12px] cursor-pointer"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Icon Size, Labels & Accent Color */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
                  Icon size &amp; labels
                </p>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'sm', label: 'SM' },
                      { id: 'md', label: 'MD' },
                      { id: 'lg', label: 'LG' },
                    ] as { id: DockIconSize; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-selected={dockPrefs.iconSize === opt.id}
                      onClick={() => updatePref('iconSize', opt.id)}
                      className="studio-chip h-10 flex-1 justify-center px-2 font-mono text-[12px] cursor-pointer"
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    data-selected={dockPrefs.showLabels}
                    aria-pressed={dockPrefs.showLabels}
                    onClick={() => updatePref('showLabels', !dockPrefs.showLabels)}
                    className="studio-chip h-10 shrink-0 px-3 text-[12px] cursor-pointer"
                  >
                    Labels
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
                  Accent color
                </p>
                <div className="flex items-center gap-2">
                  {(
                    [
                      { id: 'lime', label: 'Lime', swatch: '#D7FF00' },
                      { id: 'white', label: 'White', swatch: '#FFFFFF' },
                      { id: 'blue', label: 'Blue', swatch: '#8AB4F8' },
                      { id: 'mint', label: 'Mint', swatch: '#4ADE80' },
                    ] as { id: DockAccentColor; label: string; swatch: string }[]
                  ).map((opt) => {
                    const active = dockPrefs.accent === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updatePref('accent', opt.id)}
                        aria-label={`Accent ${opt.label}`}
                        title={opt.label}
                        className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-chip)] border transition-colors cursor-pointer ${
                          active
                            ? 'border-white/40 bg-white/[0.09] text-[var(--ink)]'
                            : 'border-[var(--line)] bg-[var(--surface-elevated)] text-[var(--muted)] hover:border-[var(--line-strong)]'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full"
                          style={{ backgroundColor: opt.swatch }}
                        />
                        <span className="text-[11.5px] font-medium">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* In dock (exact order + Google icon swapper) */}
          <div className="space-y-2">
            <h4 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
              In dock ({inDockItems.length}/{MAX_BOTTOM_NAV_ITEMS}) — tap icon to swap
            </h4>
            <div className="divide-y divide-[var(--line)] overflow-hidden rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)]">
              {inDockItems.map((item, idx) => {
                const activeIconName = resolveNavIconName(item.id, dockPrefs);
                const canRemove = bottomNavItems.length > MIN_BOTTOM_NAV_ITEMS;
                const isPickingIcon = editingIconId === item.id;
                return (
                  <div key={item.id} className="px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setEditingIconId(isPickingIcon ? null : item.id)}
                          aria-label={`Change icon for ${item.label}`}
                          title="Tap to swap Google icon"
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                            isPickingIcon
                              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                              : 'border-[var(--line)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--line-strong)]'
                          }`}
                        >
                          <GoogleIcon name={activeIconName} filled={isPickingIcon} size={21} />
                        </button>
                        <div className="min-w-0">
                          <span className="block truncate text-[14px] font-medium leading-tight text-[var(--ink)]">
                            {item.label}
                          </span>
                          <span className="block truncate text-[11px] text-[var(--muted)]">
                            {activeIconName.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveItem(item.id, -1)}
                          aria-label={`Move ${item.label} left`}
                          className="studio-btn-secondary flex h-9 w-9 items-center justify-center cursor-pointer"
                        >
                          <ArrowUp className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === inDockItems.length - 1}
                          onClick={() => moveItem(item.id, 1)}
                          aria-label={`Move ${item.label} right`}
                          className="studio-btn-secondary flex h-9 w-9 items-center justify-center cursor-pointer"
                        >
                          <ArrowDown className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={!canRemove}
                          onClick={() => toggleItem(item.id)}
                          className="studio-btn-secondary h-9 min-w-[70px] px-2.5 text-[12.5px] cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>

                    {isPickingIcon && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--line-subtle)] pt-3">
                        {item.iconChoices.map((iconName) => {
                          const selected = activeIconName === iconName;
                          return (
                            <button
                              key={iconName}
                              type="button"
                              onClick={() => setIconOverride(item.id, iconName)}
                              aria-label={`Use ${iconName.replace(/_/g, ' ')} icon`}
                              title={iconName.replace(/_/g, ' ')}
                              style={
                                selected
                                  ? {
                                      backgroundColor: accentPalette.soft,
                                      borderColor: accentPalette.border,
                                      color: accentPalette.fg,
                                    }
                                  : undefined
                              }
                              className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                                selected
                                  ? ''
                                  : 'border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]'
                              }`}
                            >
                              <GoogleIcon name={iconName} filled={selected} size={22} />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Not in dock */}
          {notInDockItems.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
                Available to add
              </h4>
              <div className="divide-y divide-[var(--line)] overflow-hidden rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)]">
                {notInDockItems.map((item) => {
                  const canAdd = bottomNavItems.length < MAX_BOTTOM_NAV_ITEMS;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--muted)]">
                          <GoogleIcon name={resolveNavIconName(item.id, dockPrefs)} size={20} />
                        </span>
                        <div className="min-w-0">
                          <span className="block truncate text-[14px] font-medium leading-tight text-[var(--ink-secondary)]">
                            {item.label}
                          </span>
                          <span className="block truncate text-[11px] text-[var(--text-muted)]">
                            {item.description}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canAdd}
                        onClick={() => toggleItem(item.id)}
                        className="studio-btn-secondary h-9 min-w-[70px] px-3 text-[12.5px] cursor-pointer"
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
