import React, { useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useFocusTrap } from '../lib/useFocusTrap';
import { CornerTicks } from './ui/CardPrimitives';

/**
 * HeyGen-style slide-up bottom sheet on mobile (<768px) and compact centered modal on desktop.
 */
export function BottomSheet({
  open,
  title,
  subtitle,
  badge,
  onClose,
  children,
  flushBody = false,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  flushBody?: boolean;
}) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(sheetRef, open, onClose);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="bq-scrim fixed inset-0 z-[80] flex items-end justify-center md:items-center md:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="sheet-slide-up slab-opaque-metal relative flex max-h-[84dvh] w-full flex-col overflow-hidden rounded-t-[18px] border-0 border-t border-dotted border-white/16 bg-[#111114] text-[var(--ink)] outline-none md:max-h-[78dvh] md:max-w-[500px] md:rounded-[18px] md:border"
      >
        <CornerTicks className="hidden md:block" />
        {/* Mobile drag grabber handle */}
        <div className="flex justify-center pb-1 pt-2.5 md:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-white/22" />
        </div>

        {/* Sheet Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-dotted border-white/14 px-4 py-3 md:px-5 md:py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {badge && (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-white/[0.08] text-[var(--accent)]">
                {badge}
              </span>
            )}
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-bold tracking-[-0.015em] text-[var(--ink)]">
                {title}
              </h2>
              {subtitle && (
                <p className="truncate text-[11.5px] text-[var(--muted)]">{subtitle}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="bq-icon-btn h-10 w-10 shrink-0 rounded-full bg-white/[0.06] text-[var(--ink-secondary)] transition-colors hover:bg-white/[0.12] hover:text-[var(--ink)] cursor-pointer md:h-9 md:w-9"
          >
            <X className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div
          className={`min-h-0 flex-1 overflow-y-auto pb-[max(20px,env(safe-area-inset-bottom))] ${
            flushBody ? '' : 'px-4 py-4 md:px-5'
          }`}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
