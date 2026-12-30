import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Globe,
  LogIn,
  LogOut,
  Menu,
  Search,
  SlidersHorizontal,
  Tag,
  X,
} from 'lucide-react';
import {
  DEFAULT_DOCK_PREFS,
  DOCK_ACCENT_HEX,
  DOCK_ICON_SIZE_PX,
  NAV_ITEM_MAP,
  resolveNavIconName,
  type AppRoute,
  type BottomDockPrefs,
  type NavItemId,
} from '../lib/navConfig';
import { BrandLogo } from './BrandLogo';
import { GoogleIcon } from './GoogleIcon';
import { useI18n } from '../lib/i18n';
import { useFocusTrap } from '../lib/useFocusTrap';

export type { AppRoute };

/** Pure OLED top bar with wordmark left + secondary wallet/sign-in chip and 3-row menu right */
export function SiteHeader({
  active,
  dockPrefs = DEFAULT_DOCK_PREFS,
  onSelectNavItem,
  onOpenSettings,
  onSignIn,
  onSignOut,
  onNavigateHome,
  balanceLabel,
  userEmail,
}: {
  active: AppRoute;
  bottomNavItems: NavItemId[];
  dockPrefs?: BottomDockPrefs;
  onSelectNavItem: (id: NavItemId) => void;
  onOpenSettings: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onNavigateHome: () => void;
  balanceLabel?: string | null;
  userEmail?: string | null;
}) {
  const { lang, setLang, t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const desktopNavItems: { id: AppRoute; label: string }[] = [
    { id: 'home', label: 'Explore' },
    { id: 'image', label: 'Image' },
    { id: 'video', label: 'Video' },
    { id: 'library', label: 'Library' },
    { id: 'pricing', label: 'Pricing' },
  ];

  return (
    <header className="cinema-header-glass sticky top-0 z-40">
      <div className="mx-auto flex h-[var(--header-h)] w-full max-w-[1440px] items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-6 lg:gap-8">
          <button
            type="button"
            onClick={onNavigateHome}
            className="flex h-9 shrink-0 items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <BrandLogo className="h-[18px] w-[18px]" />
            <span className="text-[14.5px] font-bold tracking-[-0.025em] text-[var(--ink)]">
              boooqd
            </span>
          </button>

          <nav
            aria-label="Primary navigation"
            className="liquid-nav-pill hidden items-center gap-0.5 p-1 md:flex"
          >
            {desktopNavItems.map((nav) => {
              const def = NAV_ITEM_MAP[nav.id];
              const isActive = active === nav.id;
              const accentPalette = DOCK_ACCENT_HEX[dockPrefs.accent];
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => onSelectNavItem(nav.id)}
                  aria-label={def.label}
                  title={def.label}
                  aria-current={isActive ? 'page' : undefined}
                  style={
                    isActive
                      ? {
                          backgroundColor: accentPalette.soft,
                          color: accentPalette.fg,
                        }
                      : undefined
                  }
                  className={`relative flex h-[32px] w-[42px] shrink-0 items-center justify-center rounded-full transition-all duration-150 cursor-pointer ${
                    isActive
                      ? ''
                      : 'text-[var(--ink-secondary)] hover:bg-white/[0.06] hover:text-[var(--ink)]'
                  }`}
                >
                  <GoogleIcon
                    name={resolveNavIconName(nav.id, dockPrefs)}
                    filled={isActive}
                    size={20}
                  />
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectNavItem('search')}
            aria-label="Search models"
            title="Search models"
            className="bq-icon-btn h-10 w-10 rounded-[9px] text-[var(--muted)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)] cursor-pointer md:h-9 md:w-9"
          >
            <Search className="h-[16px] w-[16px]" strokeWidth={1.85} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => (userEmail ? onSelectNavItem('wallet') : onSignIn())}
            aria-label={
              userEmail
                ? `Wallet, balance ${balanceLabel || 'unavailable'}`
                : 'Sign in'
            }
            className={
              userEmail
                ? 'inline-flex h-9 shrink-0 items-center justify-center rounded-[9px] px-2.5 font-mono text-[12.5px] font-medium tabular-nums text-[var(--ink)] whitespace-nowrap transition-colors hover:bg-[var(--surface-elevated)] cursor-pointer'
                : 'studio-btn-primary inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-[9px] px-3.5 text-[12.5px] cursor-pointer'
            }
          >
            {userEmail ? balanceLabel || 'Wallet' : 'Sign in'}
          </button>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              className={`bq-icon-btn h-10 w-10 rounded-[9px] transition-colors cursor-pointer md:h-9 md:w-9 ${
                menuOpen
                  ? 'bg-[var(--surface-hover)] text-[var(--ink)]'
                  : 'text-[var(--muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]'
              }`}
            >
              {menuOpen ? (
                <X className="h-[16px] w-[16px]" strokeWidth={1.85} aria-hidden="true" />
              ) : (
                <Menu className="h-[16px] w-[16px]" strokeWidth={1.85} aria-hidden="true" />
              )}
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Navigation menu"
                className="popover-in liquid-menu-panel absolute right-0 top-[calc(100%+8px)] z-50 w-56 p-1.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onSelectNavItem('pricing');
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-[8px] px-3 text-[14px] font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  <Tag className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
                  <span>{t('nav.pricing')}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onSelectNavItem('search');
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-[8px] px-3 text-[14px] font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  <Search className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
                  <span>{t('nav.search')}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSettings();
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-[8px] px-3 text-[14px] font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  <SlidersHorizontal className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
                  <span>{t('nav.settings')}</span>
                </button>

                <div className="my-1 border-t border-dotted border-white/12 pt-1">
                  <div className="flex min-h-[44px] items-center justify-between gap-2 px-3">
                    <span className="flex items-center gap-2.5 text-[13px] font-medium text-[var(--muted)]">
                      <Globe className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                      <span>{t('nav.language')}</span>
                    </span>
                    <div className="studio-segmented" role="group" aria-label="Language switch">
                      <button
                        type="button"
                        data-active={lang === 'en'}
                        onClick={() => setLang('en')}
                        className="studio-seg-btn min-h-[30px] px-2.5 text-[11px] font-semibold cursor-pointer"
                      >
                        EN
                      </button>
                      <button
                        type="button"
                        data-active={lang === 'bn'}
                        onClick={() => setLang('bn')}
                        className="studio-seg-btn min-h-[30px] px-2.5 text-[11px] font-semibold cursor-pointer"
                      >
                        বাংলা
                      </button>
                    </div>
                  </div>
                </div>

                {userEmail ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onSignOut();
                    }}
                    className="flex min-h-[44px] w-full items-center gap-3 rounded-[8px] px-3 text-[14px] font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                    <span>{t('nav.signOut')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onSignIn();
                    }}
                    className="flex min-h-[44px] w-full items-center gap-3 rounded-[8px] px-3 text-[14px] font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    <LogIn className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
                    <span>{t('nav.signIn')}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

/** True Crystal-Clear Optical Liquid Glass Bottom Dock — floats on tap before selecting, and supports smooth horizontal sliding/scrubbing */
export function LiquidGlassBottomBar({
  active,
  items,
  dockPrefs = DEFAULT_DOCK_PREFS,
  onSelect,
  onCustomize,
}: {
  active: AppRoute;
  items: NavItemId[];
  dockPrefs?: BottomDockPrefs;
  onSelect: (id: NavItemId) => void;
  onCustomize?: () => void;
}) {
  const activeIdx = items.findIndex((id) => id === active);
  const count = Math.max(items.length, 1);
  const accentPalette = DOCK_ACCENT_HEX[dockPrefs.accent];
  const iconPx = DOCK_ICON_SIZE_PX[dockPrefs.iconSize];

  const navRef = useRef<HTMLElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const [pillSlot, setPillSlot] = useState<number>(activeIdx);
  const [isFloating, setIsFloating] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [highlightIdx, setHighlightIdx] = useState<number>(activeIdx);
  const [stretch, setStretch] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => {
      setKeyboardOpen(window.innerHeight - vv.height > 120);
    };
    onResize();
    vv.addEventListener('resize', onResize);
    return () => vv.removeEventListener('resize', onResize);
  }, []);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    lastX: number;
    lastTime: number;
    startIdx: number;
    moved: boolean;
    currentSlot: number;
  } | null>(null);

  const selectTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const stretchTimerRef = useRef<number | null>(null);
  const lastPointerUpRef = useRef<number>(0);
  const internalTargetRef = useRef<NavItemId | null>(null);
  const prevActiveIdxRef = useRef<number>(activeIdx);
  const pillSlotRef = useRef<number>(pillSlot);
  pillSlotRef.current = pillSlot;

  const clearTimers = () => {
    if (selectTimerRef.current !== null) {
      window.clearTimeout(selectTimerRef.current);
      selectTimerRef.current = null;
    }
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (stretchTimerRef.current !== null) {
      window.clearTimeout(stretchTimerRef.current);
      stretchTimerRef.current = null;
    }
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  // Sync pill with external route changes (e.g. header menu, browser back/forward, home card link)
  useEffect(() => {
    const prevIdx = prevActiveIdxRef.current;
    prevActiveIdxRef.current = activeIdx;

    if (dragRef.current) return;
    if (internalTargetRef.current && items[activeIdx] === internalTargetRef.current) {
      internalTargetRef.current = null;
      return;
    }
    internalTargetRef.current = null;

    if (activeIdx < 0) {
      setPillSlot(-1);
      setHighlightIdx(-1);
      return;
    }

    if (prevIdx !== activeIdx) {
      clearTimers();
      setIsFloating(true);
      setHighlightIdx(activeIdx);
      const dist = prevIdx >= 0 ? Math.abs(activeIdx - prevIdx) : 1;
      setStretch({
        x: Math.min(0.14, 0.04 + dist * 0.035),
        y: Math.min(0.06, 0.02 + dist * 0.015),
      });
      setPillSlot(activeIdx);
      stretchTimerRef.current = window.setTimeout(() => {
        setStretch({ x: 0, y: 0 });
      }, 150);
      settleTimerRef.current = window.setTimeout(() => {
        setIsFloating(false);
      }, 360);
    } else {
      setPillSlot(activeIdx);
      setHighlightIdx(activeIdx);
    }
  }, [activeIdx, items]);

  const computeSlotFromClientX = (clientX: number) => {
    const nav = navRef.current;
    if (!nav) return { raw: 0, clamped: 0, nearest: Math.max(0, activeIdx) };
    const rect = nav.getBoundingClientRect();
    const pad = 6; // matches p-1.5
    const innerWidth = Math.max(rect.width - pad * 2, 1);
    const slotWidth = innerWidth / count;
    const raw = (clientX - rect.left - pad) / slotWidth - 0.5;
    // Soft rubber-band overscroll outside track boundaries
    const clamped =
      raw < 0
        ? -Math.min(0.18, Math.abs(raw) * 0.25)
        : raw > count - 1
          ? count - 1 + Math.min(0.18, (raw - (count - 1)) * 0.25)
          : raw;
    const nearest = Math.max(0, Math.min(count - 1, Math.round(raw)));
    return { raw, clamped, nearest };
  };

  const triggerFloatSelect = (targetIdx: number, fromDrag = false) => {
    const targetId = items[targetIdx];
    const targetDef = targetId ? NAV_ITEM_MAP[targetId] : null;
    if (!targetId || !targetDef) return;

    clearTimers();
    const currentPos = pillSlotRef.current >= 0 ? pillSlotRef.current : targetIdx;
    const dist = Math.abs(targetIdx - currentPos);

    setIsFloating(true);
    setHighlightIdx(targetIdx);
    setPillSlot(targetIdx);

    if (dist > 0.05) {
      setStretch({
        x: Math.min(0.16, 0.05 + dist * 0.04),
        y: Math.min(0.08, 0.025 + dist * 0.015),
      });
      stretchTimerRef.current = window.setTimeout(() => {
        setStretch({ x: 0, y: 0 });
      }, fromDrag ? 110 : 155);
    } else {
      setStretch({ x: 0, y: 0 });
    }

    const isSameRoute = targetDef.kind === 'route' && targetId === active;

    if (isSameRoute) {
      // Tactile float pop on active tab
      settleTimerRef.current = window.setTimeout(() => {
        setIsFloating(false);
      }, fromDrag ? 220 : 260);
      onSelect(targetId);
      return;
    }

    if (targetDef.kind === 'action') {
      // Float to action tab, fire dialog, then float gracefully back to active route
      selectTimerRef.current = window.setTimeout(() => {
        onSelect(targetId);
      }, fromDrag ? 100 : 165);
      settleTimerRef.current = window.setTimeout(() => {
        setPillSlot(activeIdx);
        setHighlightIdx(activeIdx);
        settleTimerRef.current = window.setTimeout(() => {
          setIsFloating(false);
        }, 280);
      }, fromDrag ? 220 : 300);
      return;
    }

    // Standard route selection: pill floats & glides first, THEN selects, then settles into track
    internalTargetRef.current = targetId;
    selectTimerRef.current = window.setTimeout(() => {
      onSelect(targetId);
    }, fromDrag ? 105 : 175);

    settleTimerRef.current = window.setTimeout(() => {
      setIsFloating(false);
    }, fromDrag ? 290 : 380);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearTimers();
    const { nearest } = computeSlotFromClientX(e.clientX);

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      lastTime: performance.now(),
      startIdx: nearest,
      moved: false,
      currentSlot: activeIdx >= 0 ? activeIdx : nearest,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture
    }

    // Immediately float the liquid glass pill up when user touches/presses the nav bar
    longPressTriggeredRef.current = false;
    if (pillSlotRef.current < 0) {
      setPillSlot(nearest);
      setHighlightIdx(nearest);
    }
    setIsFloating(true);

    if (onCustomize) {
      longPressTimerRef.current = window.setTimeout(() => {
        if (dragRef.current && !dragRef.current.moved) {
          longPressTriggeredRef.current = true;
          dragRef.current = null;
          setIsDragging(false);
          setIsFloating(false);
          setStretch({ x: 0, y: 0 });
          onCustomize();
        }
      }, 560);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const totalDx = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(totalDx) >= 6) {
      drag.moved = true;
      setIsDragging(true);
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    }

    if (!drag.moved) return;

    const now = performance.now();
    const dt = Math.max(now - drag.lastTime, 8);
    const dx = e.clientX - drag.lastX;
    const velocity = Math.abs(dx / dt); // px/ms

    const { clamped, nearest } = computeSlotFromClientX(e.clientX);
    drag.currentSlot = clamped;
    drag.lastX = e.clientX;
    drag.lastTime = now;

    setPillSlot(clamped);
    setHighlightIdx(nearest);
    setStretch({
      x: Math.min(0.22, velocity * 0.14),
      y: Math.min(0.09, velocity * 0.06),
    });

    if (stretchTimerRef.current !== null) {
      window.clearTimeout(stretchTimerRef.current);
    }
    stretchTimerRef.current = window.setTimeout(() => {
      if (dragRef.current) {
        setStretch({ x: 0, y: 0 });
      }
    }, 80);
  };

  const finishPointer = (e: React.PointerEvent<HTMLElement>, cancelled: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic events
    }

    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }

    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }

    dragRef.current = null;
    lastPointerUpRef.current = Date.now();
    setIsDragging(false);

    if (cancelled) {
      setStretch({ x: 0, y: 0 });
      setPillSlot(activeIdx);
      setHighlightIdx(activeIdx);
      settleTimerRef.current = window.setTimeout(() => {
        setIsFloating(false);
      }, 220);
      return;
    }

    if (drag.moved) {
      const snapIdx = Math.max(0, Math.min(count - 1, Math.round(drag.currentSlot)));
      triggerFloatSelect(snapIdx, true);
    } else {
      const { nearest } = computeSlotFromClientX(e.clientX);
      triggerFloatSelect(nearest, false);
    }
  };

  const handleKeyboardClick = (idx: number) => {
    // Pointer interactions already handled cleanly inside pointerUp
    if (Date.now() - lastPointerUpRef.current < 350) return;
    triggerFloatSelect(idx, false);
  };

  const pillVisible = pillSlot >= -0.25 && count > 0;
  const dropTransform = isFloating
    ? `translate3d(0, -2px, 0) scale(${(1.03 + stretch.x * 0.4).toFixed(3)}, ${(1.06 - stretch.y * 0.4).toFixed(3)})`
    : 'translate3d(0, 0, 0) scale(1, 1)';

  const surfaceClass =
    dockPrefs.surface === 'clear'
      ? 'liquid-dock-shell dock-surface-clear'
      : dockPrefs.surface === 'solid'
        ? 'liquid-dock-shell dock-surface-solid'
        : dockPrefs.surface === 'borderless'
          ? 'liquid-dock-shell dock-surface-borderless'
          : 'liquid-dock-shell';

  const isFullEdge = dockPrefs.layout === 'full';
  const widthClass =
    dockPrefs.layout === 'compact'
      ? 'max-w-[276px]'
      : isFullEdge
        ? 'max-w-none !rounded-none !border-x-0 !border-b-0'
        : 'max-w-[348px]';
  const heightClass = dockPrefs.showLabels ? 'h-[64px]' : 'h-[54px]';

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center md:hidden ${
        isFullEdge
          ? 'px-0 pb-0'
          : 'px-3 pb-[max(12px,env(safe-area-inset-bottom))]'
      } ${keyboardOpen ? 'hidden' : ''}`}
    >
      <nav
        ref={navRef}
        aria-label="Bottom navigation dock"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointer(e, false)}
        onPointerCancel={(e) => finishPointer(e, true)}
        onContextMenu={(e) => {
          if (onCustomize) e.preventDefault();
        }}
        className={`pointer-events-auto ${surfaceClass} ${widthClass} ${heightClass} flex w-full select-none items-center px-1.5 ${
          isFullEdge ? 'pb-[env(safe-area-inset-bottom)]' : ''
        }`}
        style={{
          touchAction: 'none',
        }}
      >
        {pillVisible && dockPrefs.indicator !== 'none' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 z-[1]"
            style={{
              width: `calc((100% - 12px) / ${count})`,
              transform: `translate3d(${pillSlot * 100}%, 0, 0)`,
              transition: isDragging
                ? 'none'
                : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
              willChange: 'transform',
            }}
          >
            {dockPrefs.indicator === 'pill' && (
              <div
                className="liquid-active-drop static inset-auto h-full w-full"
                data-dragging={isDragging ? 'true' : 'false'}
                style={{
                  transform: dropTransform,
                  background: `linear-gradient(180deg, ${accentPalette.soft} 0%, transparent 120%)`,
                  boxShadow: `0 6px 18px -8px ${accentPalette.glow}`,
                }}
              />
            )}
            {dockPrefs.indicator === 'dot' && (
              <div className="flex h-full items-end justify-center pb-1">
                <span
                  className="h-1.5 w-1.5 rounded-full transition-transform duration-150"
                  style={{
                    backgroundColor: accentPalette.fg,
                    boxShadow: `0 0 8px ${accentPalette.glow}`,
                  }}
                />
              </div>
            )}
            {dockPrefs.indicator === 'bar' && (
              <div className="flex h-full items-end justify-center pb-0.5">
                <span
                  className="h-[3px] w-6 rounded-full"
                  style={{
                    backgroundColor: accentPalette.fg,
                    boxShadow: `0 0 10px ${accentPalette.glow}`,
                  }}
                />
              </div>
            )}
          </div>
        )}

        {items.map((id, idx) => {
          const def = NAV_ITEM_MAP[id];
          if (!def) return null;
          const isActive = def.kind === 'route' && active === id;
          const isLensTarget = isFloating ? highlightIdx === idx : isActive;
          return (
            <button
              key={id}
              type="button"
              draggable={false}
              onClick={() => handleKeyboardClick(idx)}
              aria-label={def.label}
              title={def.label}
              aria-current={isActive ? 'page' : undefined}
              style={isLensTarget ? { color: accentPalette.fg } : undefined}
              className={`relative z-10 flex h-full flex-1 flex-col items-center justify-center gap-0.5 transition-colors duration-150 cursor-pointer ${
                isLensTarget
                  ? ''
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <GoogleIcon
                name={resolveNavIconName(id, dockPrefs)}
                filled={isLensTarget}
                size={iconPx}
                weight={isLensTarget ? 500 : 380}
              />
              {dockPrefs.showLabels && (
                <span className="max-w-[60px] truncate text-[11px] font-medium leading-none tracking-[0.01em]">
                  {def.shortLabel}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

/** Full-frame pure OLED screen view replacing pop-up modals — occupies 100% of the viewport */
export function StudioDialog({
  open,
  title,
  subtitle,
  badge,
  hideHeader = false,
  fullBleed = false,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  hideHeader?: boolean;
  fullBleed?: boolean;
  variant?: 'float' | 'iris' | 'drawer';
  onClose: () => void;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open, onClose);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="slab-opaque-slate isolate fixed inset-0 z-[100] flex h-[100dvh] w-full flex-col overflow-hidden border-0 bg-[#0B0B0D] text-[var(--ink)] outline-none"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {!hideHeader && (
        <header className="slab-opaque-metal sticky top-0 z-20 shrink-0 border-b border-dotted border-white/14 bg-[#111114]">
          <div className="mx-auto flex h-[var(--header-h)] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              {/* Mobile-only Back button (B6) */}
              <button
                type="button"
                onClick={onClose}
                aria-label="Go back"
                className="studio-btn-secondary inline-flex h-11 w-11 shrink-0 items-center justify-center cursor-pointer md:hidden"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>

              {badge && (
                <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-dotted border-white/14 bg-white/[0.06] text-[var(--accent)] md:flex">
                  {badge}
                </div>
              )}

              <div className="min-w-0">
                <h2 className="truncate text-[16px] font-semibold leading-snug tracking-[-0.02em] text-[var(--ink)]">
                  {title}
                </h2>
                {subtitle && (
                  <p className="truncate text-[12px] text-[var(--muted)]">{subtitle}</p>
                )}
              </div>
            </div>

            {/* Desktop-only X close button (B6) */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="studio-btn-secondary hidden h-10 w-10 shrink-0 items-center justify-center cursor-pointer md:flex"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </header>
      )}

      {hideHeader && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="studio-btn-secondary fixed right-4 top-4 z-30 flex h-11 w-11 items-center justify-center cursor-pointer sm:right-6 sm:top-6 sm:h-10 sm:w-10"
        >
          <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}

      <div className="slab-opaque-slate flex-1 overflow-y-auto overflow-x-hidden bg-[#0B0B0D]">
        {fullBleed ? (
          <div className="min-h-full w-full">{children}</div>
        ) : (
          <div className="mx-auto w-full max-w-[1440px] px-4 py-6 pb-[max(32px,env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-8">
            {children}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
