import React, { useEffect, useRef, useState } from 'react';
import {
  Clapperboard,
  FolderOpen,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  Moon,
  Search,
  Sparkles,
  Sun,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { BrandLogo } from './BrandLogo';

export type AppRoute = 'home' | 'video' | 'image' | 'library' | 'wallet';

const DESKTOP_LINKS: { id: AppRoute; label: string; badge?: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'image', label: 'Image' },
  { id: 'video', label: 'Video' },
  { id: 'library', label: 'Library' },
  { id: 'wallet', label: 'Pricing' },
];

/** Higgsfield sticky header skeleton + BookvoidBd BrandLogo + Reikai shared top GlassPill */
export function SiteHeader({
  active,
  onNavigate,
  onSearch,
  balanceLabel,
  userInitial,
}: {
  active: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onSearch: () => void;
  balanceLabel?: string | null;
  userInitial?: string | null;
}) {
  const { isDark, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 transition-colors duration-200 ${
        scrolled
          ? 'bg-[var(--bg)]/78 backdrop-blur-xl border-b border-[var(--line)]'
          : 'bg-[var(--bg)]/95 border-b border-[var(--line-subtle)]'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Left: BookvoidBd origami BrandLogo + Higgsfield top nav links */}
        <div className="flex items-center gap-6 lg:gap-8 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="touch-press flex items-center gap-2.5 shrink-0 cursor-pointer"
          >
            <BrandLogo variant="mark" className="h-8 w-8 sm:h-9 sm:w-9" />
            <span className="text-[19px] font-extrabold tracking-[-0.03em] text-[var(--ink)]">
              boooqd
            </span>
          </button>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
            {DESKTOP_LINKS.map((link) => {
              const isActive = active === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => onNavigate(link.id)}
                  className={`touch-press relative rounded-full px-3.5 py-2 text-[13.5px] font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[var(--ink)] bg-[var(--surface-subtle)]'
                      : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)]/70'
                  }`}
                >
                  <span>{link.label}</span>
                  {link.badge && (
                    <span className="ml-1.5 rounded-full bg-[var(--brand)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--brand-ink)]">
                      {link.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right: Reikai shared floating Liquid Glass actions pill */}
        <div className="reikai-glass-capsule flex items-center gap-1 rounded-full p-1 shrink-0">
          <button
            type="button"
            onClick={onSearch}
            aria-label="Search models"
            className="touch-press flex h-9 w-9 items-center justify-center rounded-full text-[var(--ink)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <Search className="h-[17px] w-[17px]" strokeWidth={2.2} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              toggleTheme({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
            }}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="touch-press flex h-9 w-9 items-center justify-center rounded-full text-[var(--ink)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            {isDark ? <Sun className="h-[17px] w-[17px]" strokeWidth={2.1} /> : <Moon className="h-[17px] w-[17px]" strokeWidth={2.1} />}
          </button>

          {balanceLabel && (
            <button
              type="button"
              onClick={() => onNavigate('wallet')}
              className="touch-press hidden sm:flex items-center rounded-full px-3 py-1.5 text-[12.5px] font-bold text-[var(--brand)] tabular-nums hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              {balanceLabel}
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('wallet')}
            aria-label="Wallet and account"
            className="touch-press flex h-9 items-center gap-2 rounded-full bg-[var(--ink)] px-3.5 text-[12.5px] font-bold text-[var(--bg)] hover:opacity-90 cursor-pointer"
          >
            {userInitial ? (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--brand)] text-[11px] font-bold text-[var(--brand-ink)]">
                {userInitial}
              </span>
            ) : (
              <User className="h-3.5 w-3.5" strokeWidth={2.4} />
            )}
            <span className="hidden sm:inline">{userInitial ? 'Wallet' : 'Top up'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

const DOCK_ITEMS: { id: AppRoute; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'video', label: 'Video', icon: Clapperboard },
  { id: 'image', label: 'Image', icon: ImageIcon },
  { id: 'library', label: 'Library', icon: FolderOpen },
];

/** Reikai floating Liquid Glass capsule bar + BookvoidBd detached right circular Hub Orb */
export function FloatingLiquidDock({
  active,
  onNavigate,
  onOpenAppearance,
}: {
  active: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onOpenAppearance: () => void;
}) {
  const [hubOpen, setHubOpen] = useState(false);
  const hubRef = useRef<HTMLDivElement | null>(null);
  const activeIdx = DOCK_ITEMS.findIndex((item) => item.id === active);
  const isWalletActive = active === 'wallet';

  useEffect(() => {
    if (!hubOpen) return;
    const onDown = (e: MouseEvent) => {
      if (hubRef.current && !hubRef.current.contains(e.target as Node)) setHubOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [hubOpen]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3.5 pb-[max(14px,env(safe-area-inset-bottom))]">
      <div className="pointer-events-auto flex w-full max-w-[448px] items-center gap-2.5">
        {/* Reikai primary floating capsule bar with sliding liquid-glass lens */}
        <nav
          aria-label="Mobile navigation"
          className="reikai-glass-capsule relative flex h-[64px] flex-1 items-center rounded-full p-1"
        >
          {activeIdx >= 0 && (
            <div
              aria-hidden="true"
              className="reikai-glass-lens absolute top-1 bottom-1 left-1 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: `calc((100% - 8px) / ${DOCK_ITEMS.length})`,
                transform: `translateX(${activeIdx * 100}%)`,
              }}
            />
          )}

          {DOCK_ITEMS.map((item) => {
            const Icon = item.icon;
            const selected = item.id === active;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={selected ? 'page' : undefined}
                className="touch-press relative z-10 flex h-full flex-1 flex-col items-center justify-center gap-0.5 rounded-full cursor-pointer"
              >
                <Icon
                  className={`h-[20px] w-[20px] transition-transform duration-200 ${
                    selected ? 'scale-110 text-[var(--brand)]' : 'text-[var(--muted)]'
                  }`}
                  strokeWidth={selected ? 2.3 : 1.85}
                />
                <span
                  className={`text-[10.5px] leading-none tracking-tight ${
                    selected ? 'font-bold text-[var(--brand)]' : 'font-medium text-[var(--muted)]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* BookvoidBd detached right circular liquid-glass orb + popover hub */}
        <div ref={hubRef} className="relative shrink-0">
          {hubOpen && (
            <div
              role="menu"
              className="animate-sheet-up reikai-glass-sheet absolute bottom-[calc(100%+10px)] right-0 min-w-[188px] rounded-[22px] p-1.5 flex flex-col gap-0.5"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setHubOpen(false);
                  onNavigate('wallet');
                }}
                className="touch-press flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-[13.5px] font-semibold text-[var(--ink)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <Wallet className="h-4 w-4 text-[var(--brand)]" />
                <span>Wallet &amp; bKash</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setHubOpen(false);
                  onOpenAppearance();
                }}
                className="touch-press flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-[13.5px] font-semibold text-[var(--ink)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <Sparkles className="h-4 w-4 text-[var(--brand)]" />
                <span>Theme &amp; Colors</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (isWalletActive && !hubOpen) {
                setHubOpen(true);
              } else {
                setHubOpen((v) => !v);
              }
            }}
            aria-label="More options and wallet"
            aria-expanded={hubOpen}
            className={`reikai-glass-capsule touch-press relative flex h-[62px] w-[62px] flex-col items-center justify-center gap-0.5 rounded-full cursor-pointer ${
              isWalletActive ? 'text-[var(--brand)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            {isWalletActive && (
              <span aria-hidden="true" className="reikai-glass-lens pointer-events-none absolute inset-1 rounded-full" />
            )}
            <LayoutGrid className="relative z-10 h-[19px] w-[19px]" strokeWidth={isWalletActive ? 2.3 : 1.85} />
            <span className="relative z-10 text-[10px] leading-none font-semibold">More</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/** Reikai 28px frosted liquid-glass bottom sheet / dialog */
export function GlassSheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/48 backdrop-blur-sm p-0 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="animate-sheet-up reikai-glass-sheet relative w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] p-5 pb-8 sm:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[var(--muted)]/40 sm:hidden" />
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-[18px] font-bold tracking-[-0.02em] text-[var(--ink)]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="touch-press flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--ink)] hover:opacity-80 cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={2.3} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
