import React, { useMemo, useState } from 'react';
import { ModelLogo } from '../ModelLogo';

export interface SlideRailModelItem {
  id: string;
  name: string;
  company?: string;
}

/**
 * Borderless model slider:
 * - Selected model stays pinned permanently in the primary left slot.
 * - All other enabled models slide continuously one after another beside it.
 * - Clicking any sliding icon promotes it to the primary slot immediately.
 * - Zero borders, zero box backgrounds — pure floating icons.
 */
export function ModelSlideRail({
  kind,
  items,
  selectedId,
  onSelect,
  onOpenPicker,
}: {
  kind: 'video' | 'image';
  items: SlideRailModelItem[];
  selectedId: string;
  onSelect: (id: string) => void;
  onOpenPicker: () => void;
}) {
  const [paused, setPaused] = useState(false);

  const selectedItem = useMemo(
    () => items.find((item) => item.id === selectedId) || null,
    [items, selectedId],
  );

  const slidingItems = useMemo(
    () => items.filter((item) => item.id !== selectedId),
    [items, selectedId],
  );

  if (items.length === 0) return null;

  // Duplicate list when there are enough models so the CSS marquee loops seamlessly
  const shouldAnimate = slidingItems.length >= 2;
  const trackItems = shouldAnimate ? [...slidingItems, ...slidingItems] : slidingItems;
  const durationSec = Math.max(18, slidingItems.length * 3.2);

  return (
    <div
      className="relative z-20 flex w-full shrink-0 items-center gap-3 px-3 py-1.5 sm:px-5"
      aria-label={`${kind === 'video' ? 'Video' : 'Image'} models`}
    >
      {/* Primary pinned spot: selected model NEVER slides away */}
      <button
        type="button"
        onClick={onOpenPicker}
        aria-label={`Selected ${kind} model: ${selectedItem?.name || 'Choose model'}. Tap to browse all`}
        title={selectedItem ? `${selectedItem.name} (tap to browse all)` : 'Choose model'}
        className="group relative flex shrink-0 items-center gap-2 py-1 pr-2 text-left transition-transform duration-150 active:scale-95 cursor-pointer focus-visible:outline-none"
      >
        <span className="relative flex h-8 w-8 shrink-0 items-center justify-center">
          <ModelLogo
            modelId={selectedItem?.id || selectedId}
            modelName={selectedItem?.name}
            kind={kind}
            size={24}
          />
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-[var(--accent)]"
          />
        </span>
        <span className="hidden max-w-[132px] truncate text-[12.5px] font-semibold tracking-[-0.01em] text-[var(--ink)] sm:inline">
          {selectedItem?.name || 'Select'}
        </span>
      </button>

      {/* Hairline soft fade spacer (no box, no hard border line) */}
      <span
        aria-hidden="true"
        className="h-4 w-px shrink-0 bg-gradient-to-b from-transparent via-white/15 to-transparent"
      />

      {/* Continuously sliding rail of all other models — icon-only, zero borders */}
      <div
        className="relative min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
      >
        {slidingItems.length === 0 ? (
          <div className="h-8" />
        ) : (
          <div
            className={`model-rail-track flex w-max items-center gap-5 py-1 ${
              shouldAnimate ? 'model-rail-animate' : 'overflow-x-auto no-scrollbar'
            }`}
            style={
              shouldAnimate
                ? {
                    animationDuration: `${durationSec}s`,
                    animationPlayState: paused ? 'paused' : 'running',
                  }
                : undefined
            }
          >
            {trackItems.map((item, idx) => {
              const isDuplicate = shouldAnimate && idx >= slidingItems.length;
              return (
                <button
                  key={`${item.id}-${idx}`}
                  type="button"
                  tabIndex={isDuplicate ? -1 : 0}
                  aria-hidden={isDuplicate || undefined}
                  aria-label={isDuplicate ? undefined : `Switch to ${item.name}`}
                  title={item.name}
                  onClick={() => onSelect(item.id)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center opacity-70 transition-all duration-150 hover:scale-115 hover:opacity-100 active:scale-95 cursor-pointer focus-visible:opacity-100 focus-visible:outline-none"
                >
                  <ModelLogo
                    modelId={item.id}
                    modelName={item.name}
                    kind={kind}
                    size={21}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
