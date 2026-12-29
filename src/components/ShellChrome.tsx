import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  LogOut,
  Menu,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react';
import {
  ALL_NAV_ITEMS,
  NAV_ITEM_MAP,
  type AppRoute,
  type NavItemId,
} from '../lib/navConfig';
import { BrandLogo } from './BrandLogo';
import { ScrollProgressRail } from './MotionChrome';

export type { AppRoute };

/** SVG optical displacement filter powering crystal-clear liquid glass refraction (not frosted blur) */
function LiquidGlassRefractionFilter() {
  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      className="pointer-events-none fixed left-0 top-0 h-0 w-0 overflow-hidden"
    >
      <defs>
        <filter
          id="liquid-glass-refract"
          x="-10%"
          y="-10%"
          width="120%"
          height="120%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.012 0.045"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feGaussianBlur in="noise" stdDeviation="2.5" result="smoothNoise" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="smoothNoise"
            scale="18"
            xChannelSelector="R"
            yChannelSelector="G"
            result="displaced"
          />
          <feGaussianBlur in="displaced" stdDeviation="0.45" result="cleanGlass" />
        </filter>
        <filter
          id="liquid-pill-refract"
          x="-20%"
          y="-20%"
          width="140%"
          height="140%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.016 0.038"
            numOctaves="2"
            seed="11"
            result="pillNoise"
          />
          <feGaussianBlur in="pillNoise" stdDeviation="2.2" result="smoothPillNoise" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="smoothPillNoise"
            scale="26"
            xChannelSelector="R"
            yChannelSelector="G"
            result="pillDisplaced"
          />
          <feGaussianBlur in="pillDisplaced" stdDeviation="0.3" result="cleanLens" />
        </filter>
      </defs>
    </svg>
  );
}

/** Pure OLED top bar with monochrome wordmark left + Account CTA & collapsible clear-glass menu right */
export function SiteHeader({
  active,
  bottomNavItems,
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
  onSelectNavItem: (id: NavItemId) => void;
  onOpenSettings: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onNavigateHome: () => void;
  balanceLabel?: string | null;
  userEmail?: string | null;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    studio: false,
    account: false,
  });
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

  const remainingItems = ALL_NAV_ITEMS.filter((item) => !bottomNavItems.includes(item.id));
  const studioItems = ALL_NAV_ITEMS.filter((item) => item.group === 'workspace');
  const toggleSection = (key: string) =>
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));

  const runNavItem = (id: NavItemId) => {
    setMenuOpen(false);
    onSelectNavItem(id);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-black/90 backdrop-blur-sm">
      <LiquidGlassRefractionFilter />
      <div className="mx-auto flex h-14 md:h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onNavigateHome}
          className="animate-brand-in group flex shrink-0 items-center gap-2.5 whitespace-nowrap cursor-pointer"
        >
          <BrandLogo className="h-6 w-6 transition-transform duration-300 ease-[cubic-bezier(0.22,1.32,0.36,1)] group-hover:rotate-[-10deg] group-hover:scale-105" />
          <span className="text-[17px] font-bold tracking-[-0.025em] text-white transition-all duration-300 group-hover:tracking-[-0.01em]">
            boooqd
          </span>
        </button>

        <div className="animate-header-cta-in flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => (userEmail ? onSelectNavItem('wallet') : onSignIn())}
            className="studio-btn-primary chroma-sweep inline-flex h-10 min-w-[84px] items-center justify-center gap-1.5 px-4 text-[13px] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {userEmail ? (
              <span className="font-mono tabular-nums">{balanceLabel || 'Wallet'}</span>
            ) : (
              <span>Sign in</span>
            )}
          </button>

          {/* Clean top-right collapsible menu */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              className={`flex h-10 w-10 items-center justify-center rounded-[11px] border transition-all duration-200 cursor-pointer ${
                menuOpen
                  ? 'border-white/35 bg-white/10 text-white rotate-90'
                  : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:border-[var(--line-strong)] hover:text-white'
              }`}
            >
              {menuOpen ? <X className="h-4.5 w-4.5 -rotate-90" strokeWidth={2} /> : <Menu className="h-4.5 w-4.5" strokeWidth={2} />}
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Navigation menu"
                className="animate-popover-in liquid-menu-panel absolute right-0 top-[calc(100%+10px)] z-50 w-72 max-h-[80vh] overflow-y-auto p-3 space-y-2"
              >
                {/* Unpinned menu items immediately accessible with staggered cascade */}
                {remainingItems.length > 0 && (
                  <div className="space-y-1">
                    {remainingItems.map((item, idx) => {
                      const Icon = item.icon;
                      const isActive = item.kind === 'route' && active === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          onClick={() => runNavItem(item.id)}
                          style={{ animationDelay: `${idx * 45}ms` }}
                          className={`animate-menu-item flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-white/12 text-white'
                              : 'text-white hover:bg-white/8'
                          }`}
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/8 text-[var(--ink-secondary)]">
                            <Icon className="h-4 w-4" strokeWidth={1.85} />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold leading-tight">
                              {item.label}
                            </p>
                            <p className="truncate text-[11.5px] text-[var(--muted)]">
                              {item.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Collapsible All pages section */}
                <div className="border-t border-white/10 pt-2">
                  <button
                    type="button"
                    onClick={() => toggleSection('studio')}
                    aria-expanded={Boolean(expanded.studio)}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[12.5px] font-semibold text-[var(--ink-secondary)] hover:bg-white/6 hover:text-white cursor-pointer"
                  >
                    <span>All pages</span>
                    <ChevronDown
                      className={`h-4 w-4 text-[var(--muted)] transition-transform duration-150 ${
                        expanded.studio ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {expanded.studio && (
                    <div className="mt-1 space-y-0.5 pl-2">
                      {studioItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = item.kind === 'route' && active === item.id;
                        const isPinned = bottomNavItems.includes(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            onClick={() => runNavItem(item.id)}
                            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[12.5px] transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-white/12 font-medium text-white'
                                : 'text-[var(--ink-secondary)] hover:bg-white/6 hover:text-white'
                            }`}
                          >
                            <span className="flex items-center gap-2.5">
                              <Icon className="h-3.5 w-3.5 opacity-80" strokeWidth={1.85} />
                              <span>{item.label}</span>
                            </span>
                            {isPinned && (
                              <span className="text-[11px] text-[var(--text-muted)]">Dock</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Collapsible Account section (no theme controls) */}
                <div className="border-t border-white/10 pt-1.5">
                  <button
                    type="button"
                    onClick={() => toggleSection('account')}
                    aria-expanded={Boolean(expanded.account)}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[12.5px] font-semibold text-[var(--ink-secondary)] hover:bg-white/6 hover:text-white cursor-pointer"
                  >
                    <span>Account</span>
                    <ChevronDown
                      className={`h-4 w-4 text-[var(--muted)] transition-transform duration-150 ${
                        expanded.account ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {expanded.account && (
                    <div className="mt-1 space-y-0.5 pl-2">
                      {userEmail ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            onSignOut();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>Sign out</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            onSignIn();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] text-[var(--ink-secondary)] hover:bg-white/6 hover:text-white cursor-pointer"
                        >
                          <User className="h-3.5 w-3.5" />
                          <span>Sign in</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Direct Dock Customization Action */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSettings();
                  }}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/6 px-4 text-[13px] font-medium text-white hover:bg-white/12 transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  <span>Customize bottom bar</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <ScrollProgressRail />
    </header>
  );
}

/** True Crystal-Clear Optical Liquid Glass Bottom Dock — floats on tap before selecting, and supports smooth horizontal sliding/scrubbing */
export function LiquidGlassBottomBar({
  active,
  items,
  onSelect,
}: {
  active: AppRoute;
  items: NavItemId[];
  onSelect: (id: NavItemId) => void;
}) {
  const activeIdx = items.findIndex((id) => id === active);
  const count = Math.max(items.length, 1);

  const navRef = useRef<HTMLElement | null>(null);
  const [pillSlot, setPillSlot] = useState<number>(activeIdx);
  const [isFloating, setIsFloating] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [highlightIdx, setHighlightIdx] = useState<number>(activeIdx);
  const [stretch, setStretch] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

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
    if (pillSlotRef.current < 0) {
      setPillSlot(nearest);
      setHighlightIdx(nearest);
    }
    setIsFloating(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const totalDx = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(totalDx) >= 6) {
      drag.moved = true;
      setIsDragging(true);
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
    ? `translate3d(0, -4px, 0) scale(${(1.10 + stretch.x).toFixed(3)}, ${(1.20 - stretch.y).toFixed(3)})`
    : 'translate3d(0, 0, 0) scale(0.92, 0.92)';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(14px,env(safe-area-inset-bottom))]">
      <nav
        ref={navRef}
        aria-label="Bottom navigation dock"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointer(e, false)}
        onPointerCancel={(e) => finishPointer(e, true)}
        className="liquid-dock-shell pointer-events-auto flex h-[64px] w-full select-none items-center p-1.5"
        style={{
          maxWidth: `${Math.min(480, Math.max(236, count * 92))}px`,
          touchAction: 'none',
        }}
      >
        {/* Clipped optical refraction dock base (allows floating pill to rise outside dock edges) */}
        <div aria-hidden="true" className="liquid-dock-backdrop">
          <span className="liquid-dock-refract" />
          <span className="liquid-dock-rim" />
          <span className="liquid-dock-sheen" />
          <span className="liquid-dock-caustic" />
        </div>

        {/* Slideable floating crystal-clear liquid droplet (hidden when idle on selected tab) */}
        {pillVisible && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 z-[2]"
            style={{
              width: `calc((100% - 12px) / ${count})`,
              transform: `translate3d(${pillSlot * 100}%, 0, 0)`,
              transition: isDragging
                ? 'none'
                : 'transform 340ms cubic-bezier(0.22, 1.15, 0.36, 1)',
              willChange: 'transform',
            }}
          >
            <div
              className="liquid-active-drop h-full w-full"
              data-floating={isFloating ? 'true' : 'false'}
              data-dragging={isDragging ? 'true' : 'false'}
              style={{
                transform: dropTransform,
              }}
            >
              <span className="liquid-drop-rim" />
              <span className="liquid-drop-glint" />
              <span className="liquid-drop-caustic" />
            </div>
          </div>
        )}

        {items.map((id, idx) => {
          const def = NAV_ITEM_MAP[id];
          if (!def) return null;
          const Icon = def.icon;
          const isActive = def.kind === 'route' && active === id;
          const isLensTarget = isFloating ? highlightIdx === idx : isActive;
          const isMagnified = isFloating && highlightIdx === idx;
          return (
            <button
              key={id}
              type="button"
              draggable={false}
              onClick={() => handleKeyboardClick(idx)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative z-10 flex h-full flex-1 flex-col items-center justify-center gap-0.5 rounded-full whitespace-nowrap transition-[transform,color,opacity,filter] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                isMagnified
                  ? '-translate-y-[3px] scale-[1.09] text-white [filter:drop-shadow(0_2px_8px_rgba(0,0,0,0.92))_drop-shadow(0_0_10px_rgba(218,234,255,0.28))]'
                  : isLensTarget
                    ? 'text-white [filter:drop-shadow(0_1px_4px_rgba(0,0,0,0.88))_drop-shadow(0_0_8px_rgba(218,234,255,0.20))]'
                    : isFloating
                      ? 'text-slate-200/42 drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]'
                      : 'text-slate-200/54 hover:text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]'
              }`}
            >
              <Icon
                className={`h-[20px] w-[20px] transition-transform duration-200 ${
                  isLensTarget ? 'scale-105' : ''
                }`}
                strokeWidth={isLensTarget ? 2.3 : 1.75}
              />
              <span
                className={`text-[10.5px] leading-none tracking-[0.01em] ${
                  isLensTarget ? 'font-semibold' : 'font-medium'
                }`}
              >
                {def.shortLabel}
              </span>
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
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="anim-screen-enter fixed inset-0 z-50 flex h-[100dvh] w-full flex-col bg-black text-white overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {!hideHeader && (
        <header className="sticky top-0 z-20 shrink-0 border-b border-white/[0.08] bg-black/95 backdrop-blur-md">
          <div className="mx-auto flex h-14 md:h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3.5">
              <button
                type="button"
                onClick={onClose}
                aria-label="Go back"
                className="studio-btn-secondary inline-flex h-10 shrink-0 items-center gap-2 px-3.5 text-[13px] cursor-pointer"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-4 w-4"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M19 12H5" />
                  <path d="m12 19-7-7 7-7" />
                </svg>
                <span className="hidden sm:inline">Back</span>
              </button>

              {badge && <div className="hidden sm:flex studio-modal-badge">{badge}</div>}

              <div className="min-w-0">
                <h2 className="truncate text-[16px] sm:text-[18px] font-semibold leading-snug tracking-[-0.02em] text-white">
                  {title}
                </h2>
                {subtitle && (
                  <p className="truncate text-[12px] text-zinc-400">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="studio-dialog-close"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        </header>
      )}

      {hideHeader && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="studio-dialog-close fixed right-4 top-4 z-30 sm:right-6 sm:top-6"
        >
          <X className="h-4 w-4" strokeWidth={2} />
        </button>
      )}

      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        {fullBleed ? (
          <div className="min-h-full w-full">{children}</div>
        ) : (
          <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-10 pb-[max(32px,env(safe-area-inset-bottom))]">
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
