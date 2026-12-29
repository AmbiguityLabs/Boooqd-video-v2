import React from 'react';
import { formatTakeStatusLabel, MAX_TAKES, type StudioTakeBase } from './studioUtils';

export function TakesStrip<T extends StudioTakeBase>({
  takes,
  selectedId,
  variant = 'contact',
  onSelect,
}: {
  takes: T[];
  selectedId: string | null;
  variant?: 'contact' | 'reel';
  onSelect: (take: T) => void;
}) {
  if (takes.length === 0) return null;

  const isReel = variant === 'reel';

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">
          {isReel ? 'Timeline Reel' : 'Contact Sheet'}
        </span>
        <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
          {takes.length} / {MAX_TAKES}
        </span>
      </div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {takes.map((take, idx) => {
          const isSelected = take.id === selectedId;
          const indexLabel = String(idx + 1).padStart(2, '0');
          const statusLabel = formatTakeStatusLabel(take.status);
          const isDone = take.status === 'done';
          const isFailed = take.status === 'failed';
          const isActive = take.status === 'queued' || take.status === 'sending' || take.status === 'running';

          return (
            <button
              key={take.id}
              type="button"
              onClick={() => onSelect(take)}
              data-selected={isSelected}
              className={`group relative flex shrink-0 flex-col items-start justify-between overflow-hidden text-left transition-all duration-150 cursor-pointer ${
                isReel
                  ? 'min-h-[54px] min-w-[116px] rounded-[8px] px-3 py-2'
                  : 'min-h-[52px] min-w-[92px] rounded-[6px] px-2.5 py-2'
              } ${
                isSelected
                  ? 'border border-dotted border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--ink)]'
                  : 'border border-dotted border-white/12 bg-black/45 text-[var(--ink-secondary)] hover:border-white/28 hover:bg-black/65'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className={`font-mono text-[12px] font-semibold tabular-nums ${
                    isSelected ? 'text-[var(--accent)]' : 'text-[var(--ink)]'
                  }`}
                >
                  {isReel ? `C${indexLabel}` : `#${indexLabel}`}
                </span>
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    isDone
                      ? 'bg-[var(--ok)]'
                      : isFailed
                        ? 'bg-[var(--danger)]'
                        : isActive
                          ? 'bg-[var(--accent)] video-shimmer-opacity'
                          : 'bg-white/30'
                  }`}
                  aria-hidden="true"
                />
              </div>
              <span className="truncate font-mono text-[10.5px] text-[var(--muted)]">
                {statusLabel}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
