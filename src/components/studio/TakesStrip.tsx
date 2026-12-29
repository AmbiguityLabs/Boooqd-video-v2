import React from 'react';
import { formatTakeStatusLabel, MAX_TAKES, type StudioTakeBase } from './studioUtils';

export function TakesStrip<T extends StudioTakeBase>({
  takes,
  selectedId,
  onSelect,
}: {
  takes: T[];
  selectedId: string | null;
  onSelect: (take: T) => void;
}) {
  if (takes.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 pt-1">
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-medium text-[var(--muted)]">Takes</span>
        <span className="font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
          {takes.length}/{MAX_TAKES}
        </span>
      </div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {takes.map((take, idx) => {
          const isSelected = take.id === selectedId;
          return (
            <button
              key={take.id}
              type="button"
              onClick={() => onSelect(take)}
              data-selected={isSelected}
              className={`flex min-h-[44px] shrink-0 flex-col items-start justify-center rounded-[var(--radius-control)] border px-3.5 py-2 text-left transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--ink)]'
                  : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:border-[var(--line-strong)]'
              }`}
            >
              <span className="font-mono text-[13px] font-medium tabular-nums">
                Take {idx + 1}
              </span>
              <span className="text-[12px] text-[var(--muted)]">
                {formatTakeStatusLabel(take.status)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
